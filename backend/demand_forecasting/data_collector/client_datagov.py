"""
Data.gov.in (Open Government Data Platform India) API Client.
Retrieves official daily variety-wise mandi prices and arrivals across Indian APMC markets
for both live streaming today feeds and historical multi-day date ranges.
"""

import re
import time
import logging
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
import requests

from .config import Config, default_config
from .models import MandiRecord, CollectionFilter
from .validator import MandiDataValidator

logger = logging.getLogger(__name__)


class DataGovClient:
    """Client for querying agricultural market datasets from data.gov.in."""

    def __init__(self, config: Optional[Config] = None):
        self.config = config or default_config
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": self.config.USER_AGENT,
            "Accept": "application/json",
        })

    @staticmethod
    def _redact(message: str) -> str:
        """Removes API key query parameters from any text before logging."""
        return re.sub(r"(api-key=)[^&\s\"']+", r"\1***", str(message))

    def _execute_request(
        self,
        resource_id: str,
        params: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Executes HTTP request with exponential backoff and retry handling."""
        if not self.config.DATA_GOV_API_KEY:
            raise RuntimeError(
                "DATA_GOV_API_KEY is not set. Export the environment variable "
                "(see backend/demand_forecasting/.env.example). Obtain a key at "
                "https://data.gov.in."
            )
        url = f"{self.config.DATA_GOV_BASE_URL}/{resource_id}"
        req_params = dict(params)
        req_params["api-key"] = self.config.DATA_GOV_API_KEY
        req_params["format"] = "json"

        delay = self.config.INITIAL_RETRY_DELAY
        for attempt in range(1, self.config.MAX_RETRIES + 1):
            try:
                response = self.session.get(
                    url,
                    params=req_params,
                    timeout=self.config.REQUEST_TIMEOUT,
                )

                if response.status_code == 200:
                    try:
                        return response.json()
                    except ValueError:
                        # 200 with a malformed/non-JSON body -> retry.
                        logger.warning(
                            "Data.gov.in returned malformed JSON. Attempt "
                            f"{attempt}/{self.config.MAX_RETRIES}."
                        )

                if response.status_code == 429:
                    # Honor the server-provided Retry-After when present.
                    sleep_for = min(
                        self._parse_retry_after(response, default=delay),
                        self.config.MAX_RETRY_DELAY,
                    )
                    logger.warning(
                        f"Data.gov.in rate limited (429). Attempt {attempt}/"
                        f"{self.config.MAX_RETRIES}. Sleeping {sleep_for:.1f}s..."
                    )
                    if attempt < self.config.MAX_RETRIES:
                        time.sleep(sleep_for)
                        delay = min(delay * self.config.BACKOFF_FACTOR, self.config.MAX_RETRY_DELAY)
                    continue
                else:
                    # Response bodies never contain the key, but redact defensively.
                    logger.warning(
                        self._redact(
                            f"Data.gov.in returned HTTP {response.status_code}. Attempt "
                            f"{attempt}/{self.config.MAX_RETRIES}. "
                            f"Response: {response.text[:150]}"
                        )
                    )
            except (requests.RequestException, requests.Timeout) as ex:
                # requests exceptions embed the full URL (which contains the
                # api-key query param) -> always redact before logging.
                logger.warning(
                    self._redact(
                        f"Data.gov.in connection error ({ex}). Attempt "
                        f"{attempt}/{self.config.MAX_RETRIES}."
                    )
                )

            if attempt < self.config.MAX_RETRIES:
                time.sleep(delay)
                delay = min(delay * self.config.BACKOFF_FACTOR, self.config.MAX_RETRY_DELAY)

        raise RuntimeError(
            f"Failed to fetch data from data.gov.in after {self.config.MAX_RETRIES} attempts."
        )

    @staticmethod
    def _parse_retry_after(response, default: float) -> float:
        """Parses the Retry-After header (seconds); falls back to `default`."""
        raw = response.headers.get("Retry-After")
        if raw is None:
            return default
        try:
            return max(0.0, float(raw))
        except (TypeError, ValueError):
            return default

    @staticmethod
    def _coerce_records(data: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], int]:
        """
        Safely extracts (records, total) from an API payload, tolerating
        malformed shapes (records as dict/None, non-dict payloads,
        non-numeric total).
        """
        if not isinstance(data, dict):
            return [], 0
        raw_records = data.get("records", [])
        if isinstance(raw_records, dict):
            raw_records = [raw_records]
        if not isinstance(raw_records, list):
            raw_records = []
        try:
            total = int(data.get("total", 0))
        except (TypeError, ValueError):
            total = 0
        return raw_records, total

    def _fetch_single_query(
        self,
        resource_id: str,
        base_params: Dict[str, Any],
        max_records: Optional[int] = None,
        page_size: int = 1000,
    ) -> Tuple[List[MandiRecord], int]:
        """Paginates through a single query on a specific resource."""
        collected: List[MandiRecord] = []
        offset = 0
        total_available = None
        anomalies = 0

        while True:
            params = dict(base_params)
            params["limit"] = page_size
            params["offset"] = offset

            try:
                data = self._execute_request(resource_id, params)
            except Exception as e:
                logger.error(self._redact(f"Error fetching data at offset {offset}: {e}"))
                break

            records_batch, total = self._coerce_records(data)
            if total_available is None:
                # A zero/invalid total is treated as "unknown": keep paginating
                # until the API returns an empty batch instead of stopping early.
                total_available = total if total > 0 else None

            if not records_batch:
                break

            for raw in records_batch:
                rec, is_anomaly = MandiDataValidator.validate_and_clean_record(
                    raw, source="data.gov.in"
                )
                if rec:
                    collected.append(rec)
                if is_anomaly:
                    anomalies += 1

            offset += len(records_batch)

            if max_records and len(collected) >= max_records:
                collected = collected[:max_records]
                break

            if total_available is not None and offset >= total_available:
                break

            time.sleep(self.config.REQUEST_PACING_DELAY)

        return collected, anomalies

    def fetch_records(
        self,
        filters: Optional[CollectionFilter] = None,
        page_size: int = 1000,
        max_records: Optional[int] = None,
    ) -> Tuple[List[MandiRecord], int]:
        """
        Fetches records for single dates or complete date ranges automatically.
        Uses the historical 81.4M resource for all-India coverage (1-day lag),
        falling back through recent days until data is found.
        """
        filters = filters or CollectionFilter()
        collected_records: List[MandiRecord] = []
        total_anomalies = 0

        today = datetime.now().date()
        yesterday = today - timedelta(days=1)

        def _hist_params(commodity, state, district, market):
            """Build parameter dict for the capitalized historical 81.4M resource."""
            p = {}
            if commodity:
                p["filters[Commodity]"] = commodity  # Pass as-is; exact name required by API
            if state:
                p["filters[State]"] = state
            if district:
                p["filters[District]"] = district
            if market:
                p["filters[Market]"] = market
            return p

        def _live_params(commodity, state, district, market):
            """Build parameter dict for the lowercase live streaming resource."""
            p = {}
            if commodity:
                p["filters[commodity]"] = commodity
            if state:
                p["filters[state]"] = state
            if district:
                p["filters[district]"] = district
            if market:
                p["filters[market]"] = market
            return p

        # Case 1: No date filter -> Fetch "latest" data.
        # data.gov.in publishes the previous day's data with a ~1 day lag.
        # We walk back through the last 3 days until we find data.
        if not filters.start_date and not filters.end_date:
            logger.info("Fetching latest data from Data.gov.in (walking back up to 3 days for full state coverage)...")
            for days_back in range(0, 3):
                check_date = today - timedelta(days=days_back)
                date_str = check_date.strftime("%d/%m/%Y")
                hparams = _hist_params(filters.commodity, filters.state, filters.district, filters.market)
                hparams["filters[Arrival_Date]"] = date_str
                recs, anoms = self._fetch_single_query(
                    self.config.DATA_GOV_RESOURCE_HISTORICAL,
                    hparams,
                    max_records=max_records,
                    page_size=page_size,
                )
                if recs:
                    logger.info(f"  Found {len(recs)} records for {date_str} (days_back={days_back})")
                    collected_records.extend(recs)
                    total_anomalies += anoms
                    break
                logger.info(f"  No data for {date_str}, trying day before...")

            # Also supplement with the live resource (same-day partial data)
            lparams = _live_params(filters.commodity, filters.state, filters.district, filters.market)
            try:
                live_recs, live_anoms = self._fetch_single_query(
                    self.config.DATA_GOV_RESOURCE_LIVE,
                    lparams,
                    max_records=max_records,
                    page_size=page_size,
                )
                if live_recs:
                    logger.info(f"  Live resource supplemented {len(live_recs)} additional records.")
                    collected_records.extend(live_recs)
                    total_anomalies += live_anoms
            except Exception:
                pass

            return collected_records, total_anomalies

        # Case 2: Date range provided -> iterate across dates using historical 81.4M resource
        s_date_str = filters.start_date or filters.end_date
        e_date_str = filters.end_date or filters.start_date
        s_dt = datetime.strptime(s_date_str, "%Y-%m-%d")
        e_dt = datetime.strptime(e_date_str, "%Y-%m-%d")

        curr = s_dt
        while curr <= e_dt:
            day_str_iso = curr.strftime("%Y-%m-%d")
            day_str_gov = curr.strftime("%d/%m/%Y")
            day_params = _hist_params(filters.commodity, filters.state, filters.district, filters.market)
            day_params["filters[Arrival_Date]"] = day_str_gov
            logger.info(f"Querying Data.gov.in for date: {day_str_gov} ({day_str_iso})...")

            day_recs, day_anoms = self._fetch_single_query(
                self.config.DATA_GOV_RESOURCE_HISTORICAL,
                day_params,
                max_records=max_records,
                page_size=page_size,
            )

            # If today's data isn't available yet, fall back to yesterday
            if not day_recs and curr.date() == today:
                yest_str = yesterday.strftime("%d/%m/%Y")
                logger.info(f"  Today ({day_str_gov}) has no data yet, falling back to yesterday ({yest_str})...")
                day_params["filters[Arrival_Date]"] = yest_str
                day_recs, day_anoms = self._fetch_single_query(
                    self.config.DATA_GOV_RESOURCE_HISTORICAL, day_params,
                    max_records=max_records, page_size=page_size,
                )

            collected_records.extend(day_recs)
            total_anomalies += day_anoms

            if max_records and len(collected_records) >= max_records:
                collected_records = collected_records[:max_records]
                break

            curr += timedelta(days=1)
            time.sleep(self.config.REQUEST_PACING_DELAY)

        logger.info(
            f"Data.gov.in date-range fetch complete: {len(collected_records)} records retrieved."
        )
        return collected_records, total_anomalies

    def fetch_latest_daily_prices(
        self,
        commodity: Optional[str] = None,
        state: Optional[str] = None,
        limit: int = 500,
    ) -> List[MandiRecord]:
        """Convenience method to retrieve the latest live mandi data across India."""
        f = CollectionFilter(commodity=commodity, state=state, limit=limit)
        records, _ = self.fetch_records(f, page_size=min(limit, 1000), max_records=limit)
        return records
