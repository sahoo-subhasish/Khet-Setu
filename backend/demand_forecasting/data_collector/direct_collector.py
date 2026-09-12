"""AGMARKNET-direct collector.

This is the new production collection path.

It deliberately supports explicit series scopes only:
    commodity + state + district + market

The official AGMARKNET catalog resolves the human-readable selection into
the request IDs used by the monthly API.

"""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import List, Optional

from .agmarknet_catalog import AgmarknetCatalog
from .agmarknet_incremental import fetch_month_daily, records_from_daily
from .agmarknet_scope import AgmarknetScope
from .client_agmarknet import AgmarknetClient
from .config import Config, default_config
from .models import CollectionFilter, CollectionResult, MandiRecord
from .storage import StorageEngine


class DirectMandiDataCollector:
    """Collect canonical AGMARKNET-direct data for an explicit series."""

    def __init__(
        self,
        config: Optional[Config] = None,
        catalog: Optional[AgmarknetCatalog] = None,
        client: Optional[AgmarknetClient] = None,
        storage: Optional[StorageEngine] = None,
    ) -> None:
        self.config = config or default_config
        self.catalog = catalog or AgmarknetCatalog()
        self.client = client or AgmarknetClient()
        self.storage = storage or StorageEngine(self.config)

    def _resolve(self, filters: CollectionFilter) -> AgmarknetScope:
        if not filters.commodity:
            raise ValueError(
                "AGMARKNET-direct collection requires commodity."
            )

        if not filters.state:
            raise ValueError(
                "AGMARKNET-direct collection requires state."
            )

        if not filters.district:
            raise ValueError(
                "AGMARKNET-direct collection requires district."
            )

        if not filters.market:
            raise ValueError(
                "AGMARKNET-direct collection requires market."
            )

        return self.catalog.resolve_scope(
            commodity=filters.commodity,
            state=filters.state,
            district=filters.district,
            market=filters.market,
        )

    @staticmethod
    def _month_range(
        start_date: str,
        end_date: str,
    ) -> List[tuple[int, int]]:
        start = datetime.strptime(
            start_date,
            "%Y-%m-%d",
        ).date()

        end = datetime.strptime(
            end_date,
            "%Y-%m-%d",
        ).date()

        if start > end:
            raise ValueError(
                "start_date must be <= end_date"
            )

        months: List[tuple[int, int]] = []

        year = start.year
        month = start.month

        while (year, month) <= (end.year, end.month):
            months.append((year, month))

            if month == 12:
                year += 1
                month = 1
            else:
                month += 1

        return months

    @staticmethod
    def _filter_date_range(
        records: List[MandiRecord],
        start_date: Optional[str],
        end_date: Optional[str],
    ) -> List[MandiRecord]:
        if not start_date and not end_date:
            return records

        filtered = []

        for record in records:
            date_value = record.arrival_date

            if start_date and date_value < start_date:
                continue

            if end_date and date_value > end_date:
                continue

            filtered.append(record)

        return filtered

    def collect(
        self,
        filters: CollectionFilter,
        save_db: bool = True,
        export_parquet: bool = True,
    ) -> CollectionResult:
        """Collect all requested months for one explicit AGMARKNET series."""
        started = time.time()

        result = CollectionResult(
            start_time=datetime.now(
                timezone.utc
            ).isoformat(),
            sources_used=[],
        )

        if filters.source not in (
            "agmarknet-direct",
            "agmarknet",
        ):
            raise ValueError(
                "DirectMandiDataCollector accepts only "
                "'agmarknet-direct' source."
            )

        if not filters.start_date:
            raise ValueError(
                "AGMARKNET-direct collection requires start_date."
            )

        if not filters.end_date:
            raise ValueError(
                "AGMARKNET-direct collection requires end_date."
            )

        scope = self._resolve(filters)

        all_records: List[MandiRecord] = []

        try:
            months = self._month_range(
                filters.start_date,
                filters.end_date,
            )

            for year, month in months:
                month_result = fetch_month_daily(
                    year=year,
                    month=month,
                    scope=scope,
                    client=self.client,
                )

                daily = month_result["daily"]

                if daily.empty:
                    continue

                records = records_from_daily(
                    daily
                )

                records = self._filter_date_range(
                    records,
                    filters.start_date,
                    filters.end_date,
                )

                if filters.limit is not None:
                    remaining = (
                        filters.limit - len(all_records)
                    )

                    if remaining <= 0:
                        break

                    records = records[:remaining]

                all_records.extend(records)

                if (
                    filters.limit is not None
                    and len(all_records) >= filters.limit
                ):
                    break

            if all_records:
                result.sources_used = [
                    "Agmarknet-direct"
                ]

            result.records = all_records
            result.total_fetched = len(all_records)
            result.valid_records = len(all_records)
            result.anomalous_records = 0
            result.status = "SUCCESS"

            if save_db and all_records:
                self.storage.save_records(
                    all_records,
                    export_parquet=export_parquet,
                )

        except Exception as exc:
            result.status = "ERROR"
            result.error_message = str(exc)

        result.end_time = datetime.now(
            timezone.utc
        ).isoformat()

        result.duration_seconds = round(
            time.time() - started,
            2,
        )

        self.storage.log_job(
            result,
            commodity=filters.commodity,
            state=filters.state,
            start_date=filters.start_date,
            end_date=filters.end_date,
        )

        return result