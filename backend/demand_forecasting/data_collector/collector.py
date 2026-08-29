"""
Unified Agricultural Mandi Data Collector Orchestrator.

Coordinates data retrieval from verified sources (CEDA Agmarknet, Data.gov.in)
and persists to DuckDB (canonical) and Parquet (derived export).

Ingestion pipeline (each stage implemented as follows):

    RAW SOURCE   -> raw dicts returned by the source clients
    PARSE        -> MandiDataValidator.validate_and_clean_record (dates,
                    prices, quantities)
    NORMALIZE/   -> canonical state/district/market/commodity/variety names
    CANONICALIZE    (original spellings preserved on the record's raw_* fields)
    VALIDATE     -> price consistency (min <= modal <= max), anomaly flags,
                    missing modal prices stay None (modal_price_type="missing")
    DEDUPLICATE  -> StorageEngine.save_records collapses records sharing the
                    canonical identity, keeping the most recent retrieval
    STORE        -> DuckDB (canonical, authoritative) + Parquet (derived
                    analytical export, rebuildable from DuckDB)
"""

import time
import logging
from datetime import datetime, timezone
from typing import Optional, List

from .config import Config, default_config
from .models import MandiRecord, CollectionFilter, CollectionResult
from .client_datagov import DataGovClient
from .client_ceda import CedaAgmarknetClient
from .storage import StorageEngine

logger = logging.getLogger(__name__)


class MandiDataCollector:
    """High-level collector coordinating multi-source data ingestion."""

    def __init__(self, config: Optional[Config] = None):
        self.config = config or default_config
        self.datagov_client = DataGovClient(self.config)
        self.ceda_client = CedaAgmarknetClient(self.config)
        self.storage = StorageEngine(self.config)

    def collect(
        self,
        filters: Optional[CollectionFilter] = None,
        save_db: bool = True,
        export_parquet: bool = True,
    ) -> CollectionResult:
        """
        Executes a collection run based on specified filter criteria.
        Routes to Data.gov.in, CEDA, or both depending on source selection.
        """
        filters = filters or CollectionFilter()
        start_time = time.time()
        result = CollectionResult(
            start_time=datetime.now(timezone.utc).isoformat(),
            sources_used=[],
        )

        all_records: List[MandiRecord] = []
        total_anomalies = 0

        # Source routing
        use_datagov = filters.source in ["datagov", "all", "auto"]
        use_ceda = filters.source in ["ceda", "all", "auto"]

        # 1. Fetch from Data.gov.in
        if use_datagov:
            try:
                logger.info("Collecting from Data.gov.in OGD platform...")
                dg_records, dg_anomalies = self.datagov_client.fetch_records(
                    filters, max_records=filters.limit
                )
                all_records.extend(dg_records)
                total_anomalies += dg_anomalies
                if dg_records:
                    result.sources_used.append("data.gov.in")
            except Exception as e:
                logger.error(f"Data.gov.in collection error: {e}")
                if not use_ceda:
                    result.status = "PARTIAL_ERROR"
                    result.error_message = str(e)

        # 2. Fetch from CEDA Agmarknet
        if use_ceda:
            try:
                logger.info("Collecting from Ashoka CEDA Agmarknet Archive...")
                ceda_records, ceda_anomalies = self.ceda_client.fetch_records(filters)
                all_records.extend(ceda_records)
                total_anomalies += ceda_anomalies
                if ceda_records:
                    result.sources_used.append("Agmarknet-CEDA")
            except Exception as e:
                logger.error(f"CEDA collection error: {e}")
                if not result.error_message:
                    result.error_message = str(e)

        # Record metrics
        end_time = time.time()
        result.end_time = datetime.now(timezone.utc).isoformat()
        result.duration_seconds = round(end_time - start_time, 2)
        result.total_fetched = len(all_records)
        result.valid_records = len(all_records)
        result.anomalous_records = total_anomalies
        result.records = all_records

        # Save to Storage
        if save_db and all_records:
            self.storage.save_records(all_records, export_parquet=export_parquet)

        # Log job in audit trail
        self.storage.log_job(
            result,
            commodity=filters.commodity,
            state=filters.state,
            start_date=filters.start_date,
            end_date=filters.end_date,
        )

        logger.info(
            f"Collection finished in {result.duration_seconds}s. Total valid records: {result.valid_records}"
        )
        return result

    def collect_latest(
        self,
        commodity: Optional[str] = None,
        state: Optional[str] = None,
        limit: int = 1000,
        days_back: int = 3,
    ) -> CollectionResult:
        """
        Retrieves the most recent mandi prices across India.
        Uses the historical 81.4M resource (full all-India APMC coverage) going back
        `days_back` days to ensure we always have data regardless of the 1-day publishing lag.
        """
        from datetime import date, timedelta
        today = datetime.now().date()
        start = (today - timedelta(days=days_back - 1)).strftime("%Y-%m-%d")
        end = today.strftime("%Y-%m-%d")

        filters = CollectionFilter(
            commodity=commodity,
            state=state,
            source="datagov",
            limit=limit,
            start_date=start,
            end_date=end,
        )
        return self.collect(filters)

    def collect_historical(
        self,
        commodity: str,
        state: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        source: str = "ceda",
    ) -> CollectionResult:
        """
        Retrieves historical daily prices and arrivals over a specified date range.
        """
        filters = CollectionFilter(
            commodity=commodity,
            state=state,
            start_date=start_date,
            end_date=end_date,
            source=source,
        )
        return self.collect(filters)

