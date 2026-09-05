"""AGMARKNET public API client (monthly, no API key, no CAPTCHA endpoints).

Verified working endpoint (2026-09 probe):
  GET https://api.agmarknet.gov.in/v1/prices-and-arrivals/date-wise/specific-commodity
      params: year, month, stateId, commodityId, includeExcel=false

Verified ids: Maharashtra stateId=20, Pune districtId=364,
Onion commodityId=23, Pune(Pimpri) marketId=2148.

NOT used: /v1/daily-price-arrival/report (CAPTCHA-required) and
agmarknet PyPI package. No browser automation. No API key needed.

Rate limiting: one year/month per request with a pacing delay between calls
(default 1.5s). Intended for FUTURE incremental updates only -- historical
data already exists in the local CSV and is NOT re-downloaded.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import requests

from .client_ceda import _normalize_market_name
from .validator import MandiDataValidator

logger = logging.getLogger(__name__)

AGMARKNET_BASE = "https://api.agmarknet.gov.in/v1"
MONTHLY_ENDPOINT = f"{AGMARKNET_BASE}/prices-and-arrivals/date-wise/specific-commodity"

STATE_ID_MAHARASHTRA = 20
DISTRICT_ID_PUNE = 364
COMMODITY_ID_ONION = 23
MARKET_ID_PUNE_PIMPRI = 2148
TARGET_MARKET = "Pune(Pimpri)"

DEFAULT_TIMEOUT = 30.0
DEFAULT_PACING = 1.5
_MAX_RETRIES = 2


class AgmarknetError(RuntimeError):
    """Raised for AGMARKNET request/parse failures."""


class AgmarknetClient:
    """Fetches monthly AGMARKNET reports; parses all markets returned."""

    def __init__(self, session: Optional[requests.Session] = None,
                 timeout: float = DEFAULT_TIMEOUT,
                 pacing: float = DEFAULT_PACING):
        self.session = session or requests.Session()
        self.timeout = timeout
        self.pacing = pacing
        self._last_request_ts = 0.0

    # ------------------------------------------------------------------ #
    def _pace(self) -> None:
        wait = self.pacing - (time.time() - self._last_request_ts)
        if wait > 0:
            time.sleep(wait)
        self._last_request_ts = time.time()

    def _get(self, params: Dict[str, Any]) -> Any:
        for attempt in range(_MAX_RETRIES + 1):
            try:
                resp = self.session.get(
                    MONTHLY_ENDPOINT, params=params, timeout=self.timeout,
                    headers={"Accept": "application/json", "User-Agent":
                             "Khet-Setu/1.0 (forecast data layer)"})
                if resp.status_code in (429, 500, 502, 503, 504):
                    raise AgmarknetError(
                        f"AGMARKNET transient error {resp.status_code}")
                resp.raise_for_status()
                ctype = resp.headers.get("Content-Type", "")
                if "json" not in ctype:
                    # HTML/redirect => CAPTCHA or gateway error page
                    raise AgmarknetError(
                        f"unexpected Content-Type {ctype!r} (possible CAPTCHA page)")
                return resp.json()
            except (requests.Timeout, requests.ConnectionError) as exc:
                if attempt < _MAX_RETRIES:
                    time.sleep(2.0 * (attempt + 1))
                    continue
                raise AgmarknetError(f"AGMARKNET request failed: {exc}") from exc
        raise AgmarknetError("AGMARKNET request retries exhausted")

    def fetch_month(self, year: int, month: int,
                    state_id: int = STATE_ID_MAHARASHTRA,
                    commodity_id: int = COMMODITY_ID_ONION) -> List[Dict[str, Any]]:
        """Fetch one year/month; return structured records for ALL markets."""
        if not (1 <= month <= 12):
            raise ValueError(f"month must be 1..12, got {month}")
        self._pace()
        payload = self._get({
            "year": year, "month": month,
            "stateId": state_id, "commodityId": commodity_id,
            "includeExcel": "false",
        })
        return parse_month_response(payload)

    def fetch_month_for_market(self, year: int, month: int,
                               market: str = TARGET_MARKET,
                               state_id: int = STATE_ID_MAHARASHTRA,
                               commodity_id: int = COMMODITY_ID_ONION
                               ) -> List[Dict[str, Any]]:
        """fetch_month filtered to the exact market (whitespace-normalized)."""
        return select_market(parse_month_response_keys(
            self._get({"year": year, "month": month, "stateId": state_id,
                       "commodityId": commodity_id, "includeExcel": "false"})),
            market)


# --------------------------------------------------------------------- #
# Response parsing (pure functions, unit-testable without HTTP)
# --------------------------------------------------------------------- #
def _unwrap_rows(payload: Any) -> List[Dict[str, Any]]:
    """AGMARKNET returns either a list or {"records": [...]} / {"data": [...]}."""
    if payload is None:
        return []
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if isinstance(payload, dict):
        for key in ("records", "data", "result", "rows", "report"):
            if isinstance(payload.get(key), list):
                return [r for r in payload[key] if isinstance(r, dict)]
    raise AgmarknetError(f"unrecognized AGMARKNET response shape: {type(payload)}")


def parse_month_response(payload: Any) -> List[Dict[str, Any]]:
    """Parse a monthly response into structured records for ALL markets.

    Each record: arrival_date (YYYY-MM-DD), state, district, market,
    commodity, variety, grade, arrival_quantity (MT), min/modal/max price
    (Rs/Quintal), raw market spelling.
    """
    rows = _unwrap_rows(payload)
    records: List[Dict[str, Any]] = []
    for r in rows:
        date_val = MandiDataValidator.parse_date(
            r.get("arrival_date") or r.get("date") or r.get("report_date"))
        if not date_val:
            logger.warning("skipping row with unparseable date: %r",
                           r.get("arrival_date"))
            continue
        records.append({
            "arrival_date": date_val,
            "state": (r.get("state") or r.get("stateName") or "").strip(),
            "district": (r.get("district") or r.get("districtName") or "").strip(),
            "market": (r.get("market") or r.get("marketName") or "").strip(),
            "commodity": (r.get("commodity") or r.get("commodityName") or "").strip(),
            "variety": (r.get("variety") or "Standard").strip() or "Standard",
            "grade": (r.get("grade") or "FAQ").strip() or "FAQ",
            "arrival_quantity": MandiDataValidator.parse_float(
                r.get("arrival_quantity") if r.get("arrival_quantity") is not None
                else r.get("quantity")),
            "min_price": MandiDataValidator.parse_float(r.get("min_price")),
            "modal_price": MandiDataValidator.parse_float(r.get("modal_price")),
            "max_price": MandiDataValidator.parse_float(r.get("max_price")),
            "price_unit": "Rs/Quintal",
            "quantity_unit": "Metric Tonnes",
            "source": "Agmarknet-direct",
            "raw_market": r.get("market") or r.get("marketName"),
        })
    return records


def parse_month_response_keys(payload: Any) -> List[Dict[str, Any]]:
    """Alias kept for clarity: same parser, called with a raw payload."""
    return parse_month_response(payload)


def select_market(records: List[Dict[str, Any]],
                  market: str = TARGET_MARKET) -> List[Dict[str, Any]]:
    """Keep records whose market matches `market` after whitespace/admin
    normalization (reuses the CEDA normalizer: 'Pune(Pimpri) Apmc' == 'Pune(Pimpri)')."""
    want = _normalize_market_name(market)
    return [r for r in records if _normalize_market_name(r["market"]) == want]

