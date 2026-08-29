"""
Ashoka CEDA Agmarknet Data Service Client.
Provides deep historical daily wholesale prices (min, modal, max) and arrival quantities (2000-present).
"""

import time
import logging
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
import requests

from .config import Config, default_config
from .models import MandiRecord, CollectionFilter
from .validator import MandiDataValidator

logger = logging.getLogger(__name__)


class CedaAgmarknetClient:
    """Client for retrieving historical Agmarknet records from the Ashoka CEDA API."""

    def __init__(self, config: Optional[Config] = None):
        self.config = config or default_config
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": self.config.USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/json",
        })
        self._states_cache: Optional[List[Dict[str, Any]]] = None
        self._commodities_cache: Optional[List[Dict[str, Any]]] = None

    def get_states(self) -> List[Dict[str, Any]]:
        """Retrieves list of all Indian states with their census_state_id."""
        if self._states_cache is not None:
            return self._states_cache
        try:
            r = self.session.get(f"{self.config.CEDA_BASE_URL}/states", timeout=self.config.REQUEST_TIMEOUT)
            if r.status_code == 200:
                self._states_cache = r.json().get("data", [])
                return self._states_cache
        except Exception as e:
            logger.error(f"Error fetching CEDA states: {e}")
        return []

    def get_commodities(self) -> List[Dict[str, Any]]:
        """Retrieves list of all commodities with their commodity_id."""
        if self._commodities_cache is not None:
            return self._commodities_cache
        try:
            r = self.session.get(f"{self.config.CEDA_BASE_URL}/commodities", timeout=self.config.REQUEST_TIMEOUT)
            if r.status_code == 200:
                self._commodities_cache = r.json().get("data", [])
                return self._commodities_cache
        except Exception as e:
            logger.error(f"Error fetching CEDA commodities: {e}")
        return []

    def find_state_id(self, state_name: str) -> Optional[int]:
        """Finds state ID by exact then partial name match."""
        states = self.get_states()
        state_clean = state_name.strip().lower()
        # 1. Exact match
        for s in states:
            if s.get("census_state_name", "").lower() == state_clean:
                return s.get("census_state_id")
        # 2. Starts-with match
        for s in states:
            if s.get("census_state_name", "").lower().startswith(state_clean):
                return s.get("census_state_id")
        # 3. Contains match
        for s in states:
            if state_clean in s.get("census_state_name", "").lower():
                return s.get("census_state_id")
        return None

    def find_commodity_id(self, commodity_name: str) -> Optional[int]:
        """Finds commodity ID by exact then prefix then partial name match."""
        commodities = self.get_commodities()
        comm_clean = commodity_name.strip().lower()
        # 1. Exact match
        for c in commodities:
            if c.get("commodity_disp_name", "").lower() == comm_clean:
                return c.get("commodity_id")
        # 2. Starts-with match (e.g. "potato" matches "Potato" but not "Sweet Potato")
        for c in commodities:
            name = c.get("commodity_disp_name", "").lower()
            if name.startswith(comm_clean) and not name.startswith("sweet " + comm_clean):
                return c.get("commodity_id")
        # 3. Word-boundary contains match
        import re
        for c in commodities:
            name = c.get("commodity_disp_name", "").lower()
            if re.search(r'\b' + re.escape(comm_clean) + r'\b', name):
                return c.get("commodity_id")
        return None

    def _post_with_retry(
        self,
        endpoint: str,
        payload: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        """Executes POST request handling 429 rate limits, retry-after headers, and backoff."""
        url = f"{self.config.CEDA_BASE_URL}/{endpoint}"
        delay = self.config.INITIAL_RETRY_DELAY

        for attempt in range(1, self.config.MAX_RETRIES + 1):
            try:
                response = self.session.post(
                    url,
                    json=payload,
                    timeout=self.config.REQUEST_TIMEOUT,
                )
                
                if response.status_code == 200:
                    try:
                        body = response.json()
                    except ValueError:
                        # 200 with malformed/non-JSON body -> treat as retryable.
                        logger.warning(
                            f"CEDA returned malformed JSON from {endpoint}. Attempt "
                            f"{attempt}/{self.config.MAX_RETRIES}."
                        )
                    else:
                        if isinstance(body, dict):
                            return body.get("data", []) or []
                        return []

                if response.status_code == 429:
                    retry_after_sec = 10
                    # Try reading retry-after from response JSON or header
                    try:
                        resp_json = response.json()
                        if "retryAfter" in resp_json:
                            retry_after_sec = int(resp_json["retryAfter"])
                    except Exception:
                        pass
                    
                    if "Retry-After" in response.headers:
                        try:
                            retry_after_sec = int(response.headers["Retry-After"])
                        except Exception:
                            pass

                    # Cap maximum sleep to 60s
                    sleep_time = min(max(retry_after_sec, delay), self.config.MAX_RETRY_DELAY)
                    logger.warning(
                        f"CEDA rate limit hit (429). Attempt {attempt}/{self.config.MAX_RETRIES}. Sleeping {sleep_time:.1f}s..."
                    )
                    time.sleep(sleep_time)
                    delay = min(delay * self.config.BACKOFF_FACTOR, self.config.MAX_RETRY_DELAY)
                    continue

                logger.warning(
                    f"CEDA returned HTTP {response.status_code}. Attempt {attempt}/{self.config.MAX_RETRIES}."
                )
            except (requests.RequestException, requests.Timeout) as ex:
                logger.warning(
                    f"CEDA connection exception ({ex}). Attempt {attempt}/{self.config.MAX_RETRIES}."
                )

            if attempt < self.config.MAX_RETRIES:
                time.sleep(delay)
                delay = min(delay * self.config.BACKOFF_FACTOR, self.config.MAX_RETRY_DELAY)

        logger.error(f"Failed to fetch CEDA data from {endpoint} after {self.config.MAX_RETRIES} retries.")
        return []

    def _generate_date_chunks(
        self, start_date: str, end_date: str, chunk_days: int = 30
    ) -> List[Tuple[str, str]]:
        """Splits a date range into smaller monthly chunks to avoid request size limits."""
        s_dt = datetime.strptime(start_date, "%Y-%m-%d")
        e_dt = datetime.strptime(end_date, "%Y-%m-%d")
        chunks = []
        curr = s_dt
        while curr <= e_dt:
            nxt = min(curr + timedelta(days=chunk_days - 1), e_dt)
            chunks.append((curr.strftime("%Y-%m-%d"), nxt.strftime("%Y-%m-%d")))
            curr = nxt + timedelta(days=1)
        return chunks

    def fetch_records(
        self,
        filters: Optional[CollectionFilter] = None,
        use_district_aggregation: bool = False,
    ) -> Tuple[List[MandiRecord], int]:
        """
        Fetches historical prices and quantities for the requested commodity, state, and date range.
        Merges prices and quantities into unified MandiRecord objects.
        """
        filters = filters or CollectionFilter()
        state_id = self.find_state_id(filters.state) if filters.state else None
        commodity_id = self.find_commodity_id(filters.commodity) if filters.commodity else None

        if not commodity_id and filters.commodity:
            logger.warning(f"Could not resolve commodity name '{filters.commodity}' in CEDA catalog.")

        # Default date range: past 30 days if not provided
        end_d = filters.end_date or datetime.now().strftime("%Y-%m-%d")
        start_d = filters.start_date or (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")

        date_chunks = self._generate_date_chunks(start_d, end_d, chunk_days=30)
        chart_type = "map" if use_district_aggregation else "datadownload"

        all_records: List[MandiRecord] = []
        total_anomalies = 0

        for chunk_start, chunk_end in date_chunks:
            logger.info(
                f"Fetching CEDA data chunk: {chunk_start} to {chunk_end} (State: {filters.state}, Commodity: {filters.commodity})"
            )
            
            payload = {
                "state_id": state_id,
                "commodity_id": commodity_id,
                "district_id": None,
                "start_date": chunk_start,
                "end_date": chunk_end,
                "calculation_type": "d",
                "data_type": "modal",
                "chart_type": chart_type,
            }

            # 1. Fetch Prices
            prices_data = self._post_with_retry("prices", payload)
            time.sleep(self.config.REQUEST_PACING_DELAY)

            # 2. Fetch Quantities / Arrivals
            quantities_data = self._post_with_retry("quantities", payload)
            time.sleep(self.config.REQUEST_PACING_DELAY)

            # Build quantity lookup dictionary: key -> qty
            # Key: (date, state_name, district_name, market_name/None, commodity)
            qty_lookup: Dict[Tuple, float] = {}
            for q_raw in quantities_data:
                q_date = MandiDataValidator.parse_date(q_raw.get("t"))
                q_state = MandiDataValidator.clean_text(q_raw.get("state") or q_raw.get("state_name"))
                q_dist = MandiDataValidator.clean_text(q_raw.get("district") or q_raw.get("district_name"))
                q_mkt = MandiDataValidator.clean_text(q_raw.get("market") or q_raw.get("market_name"), default="")
                q_cmd = MandiDataValidator.clean_text(q_raw.get("cmdty") or q_raw.get("commodity"))
                q_val = MandiDataValidator.parse_float(q_raw.get("qty"))
                
                if q_date and q_val is not None:
                    lookup_key = (q_date, q_state, q_dist, q_mkt, q_cmd)
                    qty_lookup[lookup_key] = q_val

            # Process prices and attach matched quantities
            for p_raw in prices_data:
                p_date = MandiDataValidator.parse_date(p_raw.get("t"))
                p_state = MandiDataValidator.clean_text(p_raw.get("state") or p_raw.get("state_name"))
                p_dist = MandiDataValidator.clean_text(p_raw.get("district") or p_raw.get("district_name"))
                p_mkt = MandiDataValidator.clean_text(p_raw.get("market") or p_raw.get("market_name"), default="")
                p_cmd = MandiDataValidator.clean_text(p_raw.get("cmdty") or p_raw.get("commodity"))
                
                # Check for matching quantity
                lookup_key = (p_date, p_state, p_dist, p_mkt, p_cmd)
                matched_qty = qty_lookup.pop(lookup_key, None)
                if matched_qty is not None:
                    p_raw["arrival_quantity"] = matched_qty

                rec, is_anomaly = MandiDataValidator.validate_and_clean_record(
                    p_raw, source="Agmarknet-CEDA"
                )
                if rec:
                    all_records.append(rec)
                if is_anomaly:
                    total_anomalies += 1

            # Process remaining unmatched quantity records
            for (q_date, q_state, q_dist, q_mkt, q_cmd), q_val in qty_lookup.items():
                raw_q = {
                    "arrival_date": q_date,
                    "state": q_state,
                    "district": q_dist,
                    "market": q_mkt if q_mkt else q_dist,
                    "commodity": q_cmd,
                    "arrival_quantity": q_val,
                }
                rec, is_anomaly = MandiDataValidator.validate_and_clean_record(
                    raw_q, source="Agmarknet-CEDA"
                )
                if rec:
                    all_records.append(rec)

        logger.info(
            f"CEDA collection complete: {len(all_records)} valid records retrieved ({total_anomalies} anomalies)."
        )
        return all_records, total_anomalies

