"""
Data.gov.in (Open Government Data Platform India) API Client.
Retrieves official daily variety-wise mandi prices and arrivals across Indian APMC markets
for both live streaming today feeds and historical multi-day date ranges.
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


class DataGovClient:
    """Client for querying agricultural market datasets from data.gov.in."""

    def __init__(self, config: Optional[Config] = None):
        self.config = config or default_config
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": self.config.USER_AGENT,
            "Accept": "application/json",
        })

    def _execute_request(
        self,
        resource_id: str,
        params: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Executes HTTP request with exponential backoff and retry handling."""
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
                    return response.json()

                if response.status_code == 429:
                    logger.warning(
                        f"Data.gov.in rate limited (429). Attempt {attempt}/{self.config.MAX_RETRIES}. Sleeping {delay:.1f}s..."
                    )
                else:
                    logger.warning(
                        f"Data.gov.in returned HTTP {response.status_code}. Attempt {attempt}/{self.config.MAX_RETRIES}. Response: {response.text[:150]}"
                    )
            except (requests.RequestException, requests.Timeout) as ex:
                logger.warning(
                    f"Data.gov.in connection error ({ex}). Attempt {attempt}/{self.config.MAX_RETRIES}."
                )

            if attempt < self.config.MAX_RETRIES:
                time.sleep(delay)
                delay = min(delay * self.config.BACKOFF_FACTOR, self.config.MAX_RETRY_DELAY)

        raise RuntimeError(
            f"Failed to fetch data from data.gov.in after {self.config.MAX_RETRIES} attempts."
        )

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
                logger.error(f"Error fetching data at offset {offset}: {e}")
                break

            if total_available is None:
                total_available = int(data.get("total", 0))

            records_batch = data.get("records", [])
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

            if offset >= total_available:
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
        """
        filters = filters or CollectionFilter()
        collected_records: List[MandiRecord] = []
        total_anomalies = 0

        # Build base filter parameters
        base_params: Dict[str, Any] = {}
        if filters.commodity:
            base_params["filters[commodity]"] = filters.commodity
        if filters.state:
            base_params["filters[state]"] = filters.state
        if filters.district:
            base_params["filters[district]"] = filters.district
        if filters.market:
            base_params["filters[market]"] = filters.market

        # Case 1: No date filter provided -> Fetch live today feed
        if not filters.start_date and not filters.end_date:
            logger.info("Fetching latest live daily feed from Data.gov.in...")
            recs, anoms = self._fetch_single_query(
                self.config.DATA_GOV_RESOURCE_LIVE,
                base_params,
                max_records=max_records,
                page_size=page_size,
            )
            return recs, anoms

        # Case 2: Date range provided -> iterate across dates in the range
        s_date_str = filters.start_date or filters.end_date
        e_date_str = filters.end_date or filters.start_date
        s_dt = datetime.strptime(s_date_str, "%Y-%m-%d")
        e_dt = datetime.strptime(e_date_str, "%Y-%m-%d")
        today_str = datetime.now().strftime("%Y-%m-%d")

        curr = s_dt
        while curr <= e_dt:
            day_str_iso = curr.strftime("%Y-%m-%d")
            day_str_gov = curr.strftime("%d/%m/%Y")
            day_params = dict(base_params)

            # Choose resource: if today, use LIVE resource; otherwise use HISTORICAL 81.4M resource
            if day_str_iso == today_str:
                res_id = self.config.DATA_GOV_RESOURCE_LIVE
                day_params["filters[arrival_date]"] = day_str_gov
            else:
                res_id = self.config.DATA_GOV_RESOURCE_HISTORICAL
                # Historical resource uses capitalized filter keys
                hist_params: Dict[str, Any] = {}
                if filters.commodity:
                    hist_params["filters[Commodity]"] = filters.commodity
                if filters.state:
                    hist_params["filters[State]"] = filters.state
                if filters.district:
                    hist_params["filters[District]"] = filters.district
                if filters.market:
                    hist_params["filters[Market]"] = filters.market
                hist_params["filters[Arrival_Date]"] = day_str_gov
                day_params = hist_params

            logger.info(f"Querying Data.gov.in for date: {day_str_gov} ({day_str_iso})...")
            day_recs, day_anoms = self._fetch_single_query(
                res_id,
                day_params,
                max_records=max_records,
                page_size=page_size,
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
