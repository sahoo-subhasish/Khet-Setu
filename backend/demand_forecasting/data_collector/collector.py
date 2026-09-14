"""
Canonical Agricultural Mandi Data Collector.

AGMARKNET-direct is the sole production data source.

Pipeline:

    AGMARKNET API
        ↓
    catalog resolution
        ↓
    monthly/direct collection
        ↓
    validation / normalization
        ↓
    StorageEngine
        ↓
    DuckDB (canonical)
        ↓
    Parquet (derived)
    
AGMARKNET-direct is the sole production ingestion source.

"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from typing import Optional

from .config import Config, default_config
from .direct_collector import DirectMandiDataCollector
from .models import (
    CollectionFilter,
    CollectionResult,
)
from .storage import StorageEngine


logger = logging.getLogger(__name__)


SUPPORTED_SOURCE = "agmarknet-direct"


class MandiDataCollector:
    """Public collector facade for AGMARKNET-direct ingestion."""

    def __init__(
        self,
        config: Optional[Config] = None,
    ):
        self.config = config or default_config

        self.direct_collector = DirectMandiDataCollector(
            config=self.config,
        )

        self.storage = StorageEngine(
            self.config
        )

    @staticmethod
    def normalize_collection_source(
        source: Optional[str],
    ) -> str:
        """Normalize the only supported collection source."""
        value = str(
            source or SUPPORTED_SOURCE
        ).strip().lower()

        if value == "agmarknet":
            value = SUPPORTED_SOURCE

        return value

    def collect(
        self,
        filters: Optional[CollectionFilter] = None,
        save_db: bool = True,
        export_parquet: bool = True,
    ) -> CollectionResult:
        """Collect data exclusively from AGMARKNET-direct."""
        filters = (
            filters
            or CollectionFilter(
                source=SUPPORTED_SOURCE
            )
        )

        source = self.normalize_collection_source(
            filters.source
        )

        if source != SUPPORTED_SOURCE:
            raise ValueError(
                "Only AGMARKNET-direct is supported. "
                f"Received source={filters.source!r}"
            )

        return self.direct_collector.collect(
            filters,
            save_db=save_db,
            export_parquet=export_parquet,
        )

    def collect_direct(
        self,
        commodity: str,
        state: str,
        district: str,
        market: str,
        start_date: str,
        end_date: str,
        limit: Optional[int] = None,
        save_db: bool = True,
        export_parquet: bool = True,
    ) -> CollectionResult:
        """Collect one explicit AGMARKNET series."""
        filters = CollectionFilter(
            commodity=commodity,
            state=state,
            district=district,
            market=market,
            start_date=start_date,
            end_date=end_date,
            source=SUPPORTED_SOURCE,
            limit=limit,
        )

        return self.direct_collector.collect(
            filters,
            save_db=save_db,
            export_parquet=export_parquet,
        )

    def collect_historical(
        self,
        commodity: str,
        state: str,
        district: str,
        market: str,
        start_date: str,
        end_date: str,
    ) -> CollectionResult:
        """Historical collection through AGMARKNET-direct."""
        return self.collect_direct(
            commodity=commodity,
            state=state,
            district=district,
            market=market,
            start_date=start_date,
            end_date=end_date,
        )