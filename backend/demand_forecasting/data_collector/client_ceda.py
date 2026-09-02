"""
Ashoka CEDA Agmarknet Data Service Client (official authenticated API).

Provides deep historical daily wholesale prices (min, modal, max) and arrival
quantities via the official CEDA API at https://api.ceda.ashoka.edu.in/v1.

SECURITY / CREDENTIAL:
  - The authentication token is the Bearer credential in the custom
    Authorization header, obtained ONLY from the ``CEDA_API_KEY`` environment
    variable (or passed explicitly to the constructor by a caller that already
    holds it, e.g. tests).
  - The credential is NEVER hardcoded, NEVER used as a fallback/default, and
    NEVER printed or logged. URLs do not embed the token, so logging request
    URLs is safe, but the token string itself is never eligible for logging.
  - If ``CEDA_API_KEY`` is missing, any request raises :class:`CedaApiKeyError`
    with a clear "how to set it" message.

Verified behavior (2024 probe, Onion/Maharashtra/Pune/Pune(Pimpri)):
  - ``POST /agmarknet/prices`` returns a full calendar year in one request.
  - ``POST /agmarknet/quantities`` returns a full calendar year in one request.
  - price unit is Rs/Quintal; quantity unit is metric tonnes (ARRIVAL/SUPPLY,
    never demand).
  - rate limit is 40 requests/hour with ``RateLimit-Remaining`` /
    ``RateLimit-Reset`` response headers.

Quantity semantics: ``quantity`` (aka arrival_quantity) is ARRIVAL / SUPPLY
quantity. It is never a demand/offtake label and must never be treated as such
downstream.
"""

import logging
import os
import re
import time

from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import requests

from .config import Config, default_config
from .models import CollectionFilter, MandiRecord
from .validator import MandiDataValidator

logger = logging.getLogger(__name__)

CEDA_API_DEFAULT_BASE = "https://api.ceda.ashoka.edu.in/v1"

# Administrative suffixes that appear in market NAME inputs but are not part of
# the CEDA /agmarknet/markets canonical name (e.g. CEDA stores "Pune(Pimpri)"
# while a caller passes "Pune(Pimpri) Apmc"). Stripping them normalizes both
# sides so resolution is robust to such suffixes.
_MARKET_ADMIN_SUFFIX_RE = re.compile(
    r"\s+\(?(?:apmc|mandi|mkt|market|yard|sub\s*yard|uzhavar\s*sandhai)\)?\b",
    re.IGNORECASE,
)


def _normalize_market_name(name: Optional[str]) -> str:
    """Lowercases a market name and strips administrative suffix/brackets.

    "Pune(Pimpri) Apmc" and "Pune(Pimpri)" both normalize to "pune pimpri".
    """
    if not name:
        return ""
    s = str(name).strip()
    s = _MARKET_ADMIN_SUFFIX_RE.sub(" ", s)
    s = re.sub(r"[()]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s.lower()


class CedaApiKeyError(RuntimeError):
    """Raised when the CEDA API credential is missing or rejected (401/403)."""


def _load_api_key(api_key: Optional[str]) -> str:
    """Returns a stripped credential (possibly empty) -- does not raise."""
    key = api_key if api_key is not None else os.getenv("CEDA_API_KEY", "")
    if isinstance(key, str):
        key = key.strip()
    return key or ""


def _resolve_api_key(api_key: Optional[str]) -> str:
    """Returns a non-empty credential or raises a clear CedaApiKeyError."""
    key = _load_api_key(api_key)
    if not key:
        raise CedaApiKeyError(
            "CEDA_API_KEY is not set. The official CEDA API requires a Bearer "
            "credential obtained ONLY from the environment. Set it on the "
            "terminal before running, e.g.:\n"
            "  export CEDA_API_KEY=your_key   (Linux/macOS)\n"
            "  $env:CEDA_API_KEY='your_key'   (Windows PowerShell)\n"
            "Obtain a key via CEDA API registration "
            "(api.ceda.ashoka.edu.in/documentation/). The key is never read "
            "from config files or source code."
        )
class CedaAgmarknetClient:
    """Client for the official authenticated CEDA Agmarknet API.

    Preserves the public surface used by the collector/backfill
    (``fetch_records(filters)`` -> ``(List[MandiRecord], anomalies)`` and the
    ``_post_with_retry(endpoint, payload)`` helper) while speaking the
    authenticated API and normalizing its ID-based responses through the
    existing validator.
    """

    def __init__(self, config: Optional[Config] = None,
                 api_key: Optional[str] = None):
        self.config = config or default_config
        self._api_key = _load_api_key(api_key)
        self.session = requests.Session()
        headers = {
            "User-Agent": self.config.USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        if self._api_key:
            # Bearer token placed once here; never logged.
            headers["Authorization"] = "Bearer " + self._api_key
        self.session.headers.update(headers)
        # Catalog caches & lazy reverse maps (id -> canonical name).
        self._states_cache: Optional[List[Dict[str, Any]]] = None
        self._commodities_cache: Optional[List[Dict[str, Any]]] = None
        self._geographies_cache: Optional[List[Dict[str, Any]]] = None
        self._catalog_loaded: bool = False
        self._markets_loaded: set = set()
        self._state_names: Dict[int, str] = {}
        self._district_names: Dict[int, str] = {}
        self._commodity_names: Dict[int, str] = {}
        self._market_names: Dict[int, str] = {}
        # Rate-limit bookkeeping (from response headers).
        self._rl_remaining: Optional[int] = None
        self._rl_reset: Optional[int] = None

    # ------------------------------------------------------------------ base
    def _base(self) -> str:
        return getattr(self.config, "CEDA_API_BASE_URL", CEDA_API_DEFAULT_BASE)

    def _require_key(self) -> None:
        # Constructor already resolved the key; re-guards every request path
        # so any entry raises clearly if the credential was cleared.
        if not self._api_key:
            _resolve_api_key(None)

    def _auth_error_message(self, status: int = 401) -> str:
        return (
            "CEDA API rejected the credential (HTTP " + str(status) + "). The "
            "key is not accepted, missing, expired, or revoked. Regenerate the "
            "official CEDA API key and re-export CEDA_API_KEY (never "
            "hardcoded)."
        )

    def _update_rate_limit(self, headers) -> None:
        try:
            self._rl_remaining = int(headers.get("RateLimit-Remaining"))
        except (TypeError, ValueError):
            self._rl_remaining = None
        try:
            self._rl_reset = int(headers.get("RateLimit-Reset"))
        except (TypeError, ValueError):
            self._rl_reset = None

    def _rate_wait(self) -> float:
        """Seconds to sleep for rate-reset, bounded by CEDA_MAX_RATE_WAIT."""
        if self._rl_reset is not None:
            return float(min(self._rl_reset, self.config.CEDA_MAX_RATE_WAIT))
        return float(self.config.CEDA_MAX_RATE_WAIT)

    def _respect_rate_limit(self) -> None:
        """Wait before a request when the remaining budget is low."""
        # A prices+quantities pair needs >=2 slots; if fewer remain, wait for
        # the reset window instead of hammering the API.
        if self._rl_remaining is not None and self._rl_remaining < 2:
            wait = self._rate_wait()
            logger.warning(
                "CEDA rate budget low (%s remaining); waiting %.1fs for reset.",
                self._rl_remaining, wait,
            )
            time.sleep(wait)

    def _extract_rows(self, body: Any) -> List[Dict[str, Any]]:
        """Extracts the data list from the response envelope."""
        if isinstance(body, dict):
            outer = body.get("output")
            if isinstance(outer, dict) and isinstance(outer.get("data"), list):
                return outer["data"]
            if isinstance(body.get("data"), list):
                return body["data"]
        return []
# --------------------------------------------------------------- catalog
    def _token_get(self, endpoint: str) -> List[Dict[str, Any]]:
        """GET one authenticated catalog endpoint with retries/rate-limit."""
        self._require_key()
        self._respect_rate_limit()
        url = self._base() + "/" + endpoint
        delay = self.config.INITIAL_RETRY_DELAY
        for attempt in range(1, self.config.MAX_RETRIES + 1):
            try:
                resp = self.session.get(url, timeout=self.config.REQUEST_TIMEOUT)
                self._update_rate_limit(resp.headers)
                if resp.status_code == 200:
                    return self._extract_rows(resp.json())
                if resp.status_code in (401, 403):
                    raise CedaApiKeyError(self._auth_error_message(resp.status_code))
                logger.warning(
                    "CEDA GET %s -> HTTP %s (attempt %d/%d)",
                    endpoint, resp.status_code, attempt, self.config.MAX_RETRIES,
                )
            except CedaApiKeyError:
                raise
            except (requests.RequestException, requests.Timeout) as ex:
                logger.warning(
                    "CEDA GET %s connection error (%s). attempt %d/%d.",
                    endpoint, ex, attempt, self.config.MAX_RETRIES,
                )
            if attempt < self.config.MAX_RETRIES:
                time.sleep(delay)
                delay = min(delay * self.config.BACKOFF_FACTOR,
                            self.config.MAX_RETRY_DELAY)
        logger.error("Failed to GET CEDA %s after %d retries.",
                     endpoint, self.config.MAX_RETRIES)
        return []

    def get_commodities(self) -> List[Dict[str, Any]]:
        """Retrieves all commodities (cached) with commodity_id/name."""
        if self._commodities_cache is not None:
            return self._commodities_cache
        self._commodities_cache = self._token_get("agmarknet/commodities")
        self._commodity_names = {
            c["commodity_id"]: c["commodity_name"]
            for c in self._commodities_cache
            if c.get("commodity_id") is not None and c.get("commodity_name")
        }
        return self._commodities_cache

    def get_geographies(self) -> List[Dict[str, Any]]:
        """Retrieves states and districts (cached) and builds reverse maps."""
        if self._geographies_cache is not None:
            return self._geographies_cache
        self._geographies_cache = self._token_get("agmarknet/geographies")
        for g in self._geographies_cache:
            if g.get("census_state_id") is not None and g.get("census_state_name"):
                self._state_names.setdefault(
                    g["census_state_id"], g["census_state_name"])
            if g.get("census_district_id") is not None and g.get("census_district_name"):
                self._district_names.setdefault(
                    g["census_district_id"], g["census_district_name"])
        return self._geographies_cache

    def get_states(self) -> List[Dict[str, Any]]:
        """Distinct state-level rows (cached)."""
        if self._states_cache is not None:
            return self._states_cache
        seen: Dict[int, Dict[str, Any]] = {}
        for g in self.get_geographies():
            if g.get("census_state_id") is not None and g.get("census_state_name"):
                seen.setdefault(g["census_state_id"], {
                    "census_state_id": g["census_state_id"],
                    "census_state_name": g["census_state_name"],
                })
        self._states_cache = list(seen.values())
        return self._states_cache

    def _ensure_catalog(self) -> None:
        """Loads commodity + geography maps if not already populated."""
        if self._catalog_loaded:
            return
        try:
            self.get_commodities()
        except Exception as ex:  # noqa: BLE001 - best-effort augmentation
            logger.warning("CEDA commodity catalog unavailable: %s", ex)
        try:
            self.get_geographies()
        except Exception as ex:  # noqa: BLE001
            logger.warning("CEDA geography catalog unavailable: %s", ex)
        self._catalog_loaded = True

    def _ensure_market_names(self, commodity_id, state_id, district_id) -> None:
        if commodity_id is None or state_id is None or district_id is None:
            return
        key = (commodity_id, state_id, district_id)
        if key in self._markets_loaded:
            return
        rows = self._post_with_retry("markets", {
            "commodity_id": commodity_id,
            "state_id": state_id,
            "district_id": district_id,
            "indicator": "price",
        })
        for r in rows:
            if r.get("market_id") is not None and r.get("market_name"):
                self._market_names.setdefault(r["market_id"], r["market_name"])
        self._markets_loaded.add(key)
# ----------------------------------------------------------- requests
    def _post_with_retry(self, endpoint: str,
                         payload: Dict[str, Any]) -> List[Dict[str, Any]]:
        """POSTs an authenticated endpoint with rate-limit + retry handling.

        Endpoint is a CEDA sub-path such as ``prices``, ``quantities`` or
        ``markets`` (resolved against ``<base>/agmarknet/<endpoint>``).
        """
        self._require_key()
        self._respect_rate_limit()
        url = self._base() + "/agmarknet/" + endpoint
        delay = self.config.INITIAL_RETRY_DELAY
        for attempt in range(1, self.config.MAX_RETRIES + 1):
            try:
                resp = self.session.post(url, json=payload,
                                         timeout=self.config.REQUEST_TIMEOUT)
                self._update_rate_limit(resp.headers)
                if resp.status_code == 200:
                    try:
                        body = resp.json()
                    except ValueError:
                        logger.warning(
                            "CEDA returned non-JSON from %s (attempt %d/%d).",
                            endpoint, attempt, self.config.MAX_RETRIES,
                        )
                    else:
                        return self._extract_rows(body)
                elif resp.status_code in (401, 403):
                    raise CedaApiKeyError(
                        self._auth_error_message(resp.status_code))
                elif resp.status_code == 429:
                    # Do not hammer. Wait until the documented reset window.
                    self._update_rate_limit(resp.headers)
                    sleep_time = self._rate_wait()
                    try:
                        ra = int(resp.headers.get("Retry-After"))
                        sleep_time = min(ra, self.config.CEDA_MAX_RATE_WAIT)
                    except (TypeError, ValueError):
                        pass
                    logger.warning(
                        "CEDA rate limit (429) on %s; sleeping %.1fs "
                        "(attempt %d/%d).",
                        endpoint, sleep_time, attempt, self.config.MAX_RETRIES,
                    )
                    time.sleep(sleep_time)
                    continue
                else:
                    logger.warning(
                        "CEDA %s -> HTTP %s (attempt %d/%d).",
                        endpoint, resp.status_code, attempt,
                        self.config.MAX_RETRIES,
                    )
            except CedaApiKeyError:
                raise
            except (requests.RequestException, requests.Timeout) as ex:
                logger.warning(
                    "CEDA %s connection error (%s). attempt %d/%d.",
                    endpoint, ex, attempt, self.config.MAX_RETRIES,
                )
            if attempt < self.config.MAX_RETRIES:
                time.sleep(delay)
                delay = min(delay * self.config.BACKOFF_FACTOR,
                            self.config.MAX_RETRY_DELAY)
        logger.error("Failed to fetch CEDA %s after %d retries.",
                     endpoint, self.config.MAX_RETRIES)
        return []


# ------------------------------------------------------------ resolvers
    def find_state_id(self, state_name: str) -> Optional[int]:
        """Finds state ID by exact / starts-with / contains name match."""
        states = self.get_states()
        clean = state_name.strip().lower()
        for s in states:
            if s.get("census_state_name", "").lower() == clean:
                return s.get("census_state_id")
        for s in states:
            if s.get("census_state_name", "").lower().startswith(clean):
                return s.get("census_state_id")
        for s in states:
            if clean in s.get("census_state_name", "").lower():
                return s.get("census_state_id")
        return None

    def find_district_id(self, state_id: int, district_name: str) -> Optional[int]:
        """Finds district ID by name within a state, exact then contains."""
        geos = self.get_geographies()
        clean = district_name.strip().lower()
        for g in geos:
            if (g.get("census_state_id") == state_id
                    and g.get("census_district_name", "").lower() == clean):
                return g.get("census_district_id")
        for g in geos:
            if (g.get("census_state_id") == state_id
                    and clean in g.get("census_district_name", "").lower()):
                return g.get("census_district_id")
        return None

    def find_commodity_id(self, commodity_name: str) -> Optional[int]:
        """Finds commodity ID by exact / prefix / contains name match."""
        commodities = self.get_commodities()
        clean = commodity_name.strip().lower()
        for c in commodities:
            if c.get("commodity_name", "").lower() == clean:
                return c.get("commodity_id")
        import re
        for c in commodities:
            name = c.get("commodity_name", "").lower()
            if name.startswith(clean) and not name.startswith("sweet " + clean):
                return c.get("commodity_id")
        for c in commodities:
            name = c.get("commodity_name", "").lower()
            if re.search(r"\b" + re.escape(clean) + r"\b", name):
                return c.get("commodity_id")
        return None

    def find_market_id(self, market_name: str, commodity_id: Optional[int] = None,
                       state_id: Optional[int] = None,
                       district_id: Optional[int] = None) -> Optional[int]:
        """Finds market ID by name, loading the district's market map first.

        Market names are normalized (administrative suffixes such as APMC /
        Mandi / Mkt / Market stripped and case-folded) before matching, so
        "Pune(Pimpri) Apmc" resolves to the same id as CEDA's stored
        "Pune(Pimpri)".
        """
        if commodity_id and state_id and district_id:
            self._ensure_market_names(commodity_id, state_id, district_id)
        clean = _normalize_market_name(market_name)
        for mid, name in self._market_names.items():
            if _normalize_market_name(name) == clean:
                return mid
        for mid, name in self._market_names.items():
            if clean and clean in _normalize_market_name(name):
                return mid
        return None


    def _augment_names(self, row: Dict[str, Any]) -> Dict[str, Any]:
        """Fills canonical names (and quantity alias) into an ID-based row.

        Tolerant: if a row already carries names (legacy anonymous shape) it is
        passed through unchanged apart from the quantity alias.
        """
        out = dict(row)
        if out.get("arrival_quantity") is None and out.get("quantity") is not None:
            out["arrival_quantity"] = out["quantity"]

        if not (out.get("state") or out.get("state_name")) \
                or not (out.get("commodity") or out.get("commodity_name")
                        or out.get("cmdty")):
            self._ensure_catalog()

        sid = out.get("census_state_id") or out.get("state_id")
        if sid is not None and not (out.get("state") or out.get("state_name")):
            name = self._state_names.get(sid)
            if name:
                out["state_name"] = name

        did = out.get("census_district_id") or out.get("district_id")
        if did is not None and not (out.get("district") or out.get("district_name")):
            name = self._district_names.get(did)
            if name:
                out["district_name"] = name

        cid = out.get("commodity_id")
        if cid is not None and not (out.get("commodity") or out.get("commodity_name")
                                    or out.get("cmdty")):
            name = self._commodity_names.get(cid)
            if name:
                out["commodity_name"] = name

        mid = out.get("market_id")
        if mid is not None and not (out.get("market") or out.get("market_name")):
            name = self._market_names.get(mid)
            if not name:
                self._ensure_market_names(cid, sid, did)
                name = self._market_names.get(mid)
            if name:
                out["market_name"] = name
        return out

    def _generate_date_chunks(self, start_date: str, end_date: str,
                              chunk_days: Optional[int] = None,
                              ) -> List[Tuple[str, str]]:
        """Splits a date range into chunks of at most ``chunk_days`` days.

        Defaults to config ``CEDA_CHUNK_DAYS`` (366), so an entire calendar
        year is one request -- no artificial 30-day splitting.
        """
        if chunk_days is None:
            chunk_days = int(getattr(self.config, "CEDA_CHUNK_DAYS", 366))
        s_dt = datetime.strptime(start_date, "%Y-%m-%d")
        e_dt = datetime.strptime(end_date, "%Y-%m-%d")
        chunks: List[Tuple[str, str]] = []
        curr = s_dt
        while curr <= e_dt:
            nxt = min(curr + timedelta(days=chunk_days - 1), e_dt)
            chunks.append((curr.strftime("%Y-%m-%d"), nxt.strftime("%Y-%m-%d")))
            curr = nxt + timedelta(days=1)
        return chunks

    @staticmethod
    def _row_id_tuple(row: Dict[str, Any]) -> Tuple:
        """(date, commodity, state, district, market) ids used to join."""
        return (
            MandiDataValidator.parse_date(
                row.get("date") or row.get("t") or row.get("arrival_date")),
            row.get("commodity_id"),
            row.get("census_state_id") or row.get("state_id"),
            row.get("census_district_id") or row.get("district_id"),
            row.get("market_id"),
        )
    def fetch_records(
        self,
        filters: Optional[CollectionFilter] = None,
        use_district_aggregation: bool = False,
    ) -> Tuple[List[MandiRecord], int]:
        """Fetches historical prices + quantities and joins them.

        Returns (records, anomaly_count). Quantity is ARRIVAL/SUPPLY and is
        attached to a matching price record; orphan quantities become
        quantity-only records. Names for ID-only rows resolve via catalog.
        """
        filters = filters or CollectionFilter()
        commodity_id = (self.find_commodity_id(filters.commodity)
                        if filters.commodity else None)
        state_id = (self.find_state_id(filters.state) if filters.state else None)
        if not commodity_id and filters.commodity:
            logger.warning("Could not resolve commodity %r in CEDA catalog.",
                filters.commodity)
        district_id = None
        if filters.district and state_id is not None:
            district_id = self.find_district_id(state_id, filters.district)
            if district_id is None:
                logger.warning("Could not resolve district %r in state id %s.",
                    filters.district, state_id)
        market_id = None
        if filters.market and district_id is not None:
            market_id = self.find_market_id(
                filters.market, commodity_id, state_id, district_id)
            if market_id is None:
                logger.warning("Could not resolve market %r in district id %s; "
                    "falling back to all markets.", filters.market, district_id)
        end_d = filters.end_date or datetime.now().strftime("%Y-%m-%d")
        start_d = filters.start_date or (
            datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
        date_chunks = self._generate_date_chunks(start_d, end_d)
        all_records: List[MandiRecord] = []
        total_anomalies = 0
        for chunk_start, chunk_end in date_chunks:
            payload: Dict[str, Any] = {
                "commodity_id": commodity_id,
                "state_id": state_id,
                "from_date": chunk_start,
                "to_date": chunk_end,
            }
            if district_id is not None:
                payload["district_id"] = [district_id]
            if market_id is not None:
                payload["market_id"] = [market_id]
            prices_data = self._post_with_retry("prices", payload)
            time.sleep(self.config.REQUEST_PACING_DELAY)
            quantities_data = self._post_with_retry("quantities", payload)
            time.sleep(self.config.REQUEST_PACING_DELAY)
            # quantity lookup keyed by ids; joins price/quantity rows exactly.
            # The original quantity row is retained so unmatched (orphan)
            # arrivals keep their source names (market_name/cmdty) instead of
            # being rebuilt from ids alone -- the validator would otherwise
            # drop them as "Unknown" commodity/market.
            qty_lookup: Dict[Tuple, Tuple[float, Dict[str, Any]]] = {}
            for q_raw in quantities_data:
                q_key = self._row_id_tuple(q_raw)
                q_val = MandiDataValidator.parse_float(
                    q_raw.get("quantity") or q_raw.get("qty"))
                if q_key[0] and q_val is not None:
                    qty_lookup[q_key] = (q_val, dict(q_raw))
            for p_raw in prices_data:
                row = self._augment_names(p_raw)
                p_key = self._row_id_tuple(p_raw)
                entry = qty_lookup.pop(p_key, None)
                if entry is not None:
                    row["arrival_quantity"] = entry[0]
                rec, is_anomaly = MandiDataValidator.validate_and_clean_record(
                    row, source="Agmarknet-CEDA")
                if rec:
                    all_records.append(rec)
                if is_anomaly:
                    total_anomalies += 1
            for q_key, (q_val, q_raw) in qty_lookup.items():
                q_row = dict(q_raw)
                q_row["arrival_quantity"] = q_val
                row = self._augment_names(q_row)
                rec, is_anomaly = MandiDataValidator.validate_and_clean_record(
                    row, source="Agmarknet-CEDA")
                if rec:
                    all_records.append(rec)
                if is_anomaly:
                    total_anomalies += 1
        logger.info(
            "CEDA collection complete: %d valid records (%d anomalies).",
            len(all_records), total_anomalies,
        )
        return all_records, total_anomalies
