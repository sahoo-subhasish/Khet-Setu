"""AGMARKNET public API client (monthly, no API key, no CAPTCHA endpoints).

Verified working endpoint (2026-09 probe):
  GET https://api.agmarknet.gov.in/v1/prices-and-arrivals/date-wise/specific-commodity
      params: year, month, stateId, commodityId, includeExcel=false

Verified ids: Maharashtra stateId=20, Pune districtId=364,
Onion commodityId=23, Pune(Pimpri) marketId=2148.

NOT used: /v1/daily-price-arrival/report (CAPTCHA-required) and
agmarknet PyPI package. No browser automation. No API key needed.

Rate limiting: one year/month per request with a pacing delay between calls
(default 1.5s).Intended for incremental production updates. Historical data should be
backfilled only through an explicit, verified scope and should not be
silently downloaded for arbitrary series.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import requests
from .agmarknet_scope import (
    AgmarknetScope,
    PUNE_PIMPRI_ONION,
)
from .market_normalization import normalize_market_name
from .validator import MandiDataValidator

logger = logging.getLogger(__name__)

AGMARKNET_BASE = "https://api.agmarknet.gov.in/v1"
MONTHLY_ENDPOINT = f"{AGMARKNET_BASE}/prices-and-arrivals/date-wise/specific-commodity"


DEFAULT_TIMEOUT = 30.0
DEFAULT_PACING = 1.5
_MAX_RETRIES = 2


class AgmarknetError(RuntimeError):
    """Raised for AGMARKNET request/parse failures."""


class AgmarknetClient:
    """Fetches monthly AGMARKNET reports for an explicit verified scope."""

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

    def fetch_month(
        self,
        year: int,
        month: int,
        scope: AgmarknetScope = PUNE_PIMPRI_ONION,
    ) -> List[Dict[str, Any]]:
        if not (1 <= month <= 12):
            raise ValueError(f"month must be 1..12, got {month}")

        self._pace()

        payload = self._get({
            "year": year,
            "month": month,
            "stateId": scope.state_id,
            "commodityId": scope.commodity_id,
            "includeExcel": "false",
        })

        return parse_month_response(payload)

    def fetch_month_for_market(
        self,
        year: int,
        month: int,
        scope: AgmarknetScope = PUNE_PIMPRI_ONION,
    ) -> List[Dict[str, Any]]:
        records = self.fetch_month(
            year,
            month,
            scope=scope,
        )

        return select_market(
            records,
            scope.market,
        )


# --------------------------------------------------------------------- #
# Response parsing (pure functions, unit-testable without HTTP)
# --------------------------------------------------------------------- #
def _flatten_market_blocks(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Flatten the live nested shape into flat per-variety row dicts.

    Verified live shape (2026-09):
        {"success": ..., "markets": [
            {"marketName": "Pune(Pimpri)", "dates": [
                {"arrivalDate": "01/09/2026", "total_arrivals": 2.5,
                 "data": [{"arrivals": 2.5, "variety": "Local",
                           "minimumPrice": 1500.0, "modalPrice": 2750.0,
                           "maximumPrice": 4000.0}, ...]}, ...]}, ...]}
    Returns rows keyed exactly like the legacy flat rows (arrival_date,
    state/district unknown at this level -> empty strings; market/variety/
    quantity/prices under the parser's canonical names) so a single
    parser handles both shapes.
    """
    rows: List[Dict[str, Any]] = []
    for mkt in payload.get("markets", []):
        if not isinstance(mkt, dict):
            continue
        market_name = (mkt.get("marketName") or mkt.get("market") or "")
        for day in mkt.get("dates", []):
            if not isinstance(day, dict):
                continue
            # Raw DD/MM/YYYY string; parse_month_response -> parse_date
            # normalizes it (single parsing point for both shapes).
            arrival_date = (day.get("arrivalDate")
                            or day.get("arrival_date"))
            for r in day.get("data", []):
                if not isinstance(r, dict):
                    continue
                qty = r.get("arrivals")
                if qty is None:
                    qty = r.get("arrival_quantity")
                # Only the keys parse_month_response consumes; units/source
                # are re-derived there (Rs/Quintal, Metric Tonnes,
                # Agmarknet-direct).
                rows.append({
                    "arrival_date": arrival_date,
                    "market": str(market_name).strip(),
                    "variety": str(r.get("variety") or "Standard").strip()
                               or "Standard",
                    "arrival_quantity": MandiDataValidator.parse_float(qty),
                    "min_price": MandiDataValidator.parse_float(
                        r.get("minimumPrice")),
                    "modal_price": MandiDataValidator.parse_float(
                        r.get("modalPrice")),
                    "max_price": MandiDataValidator.parse_float(
                        r.get("maximumPrice")),
                })
    return rows


def _unwrap_rows(payload: Any) -> List[Dict[str, Any]]:
    """AGMARKNET returns either a list or {"records": [...]} / {"data": [...]}
    (legacy flat shapes) or the live nested {"markets": [{"dates": [...]}]}."""
    if payload is None:
        return []
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if isinstance(payload, dict):
        # Live nested shape (verified 2026-09): markets -> dates -> data.
        if isinstance(payload.get("markets"), list):
            return _flatten_market_blocks(payload)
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


def select_market(
    records: List[Dict[str, Any]],
    market: str,
) -> List[Dict[str, Any]]:
    """Keep records whose market matches `market` after normalization."""
    want = normalize_market_name(market)
    return [
        r for r in records
        if normalize_market_name(r["market"]) == want
    ]

