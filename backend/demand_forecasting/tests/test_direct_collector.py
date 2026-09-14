from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from data_collector.config import Config
from data_collector.direct_collector import (
    DirectMandiDataCollector,
)
from data_collector.models import (
    CollectionFilter,
    MandiRecord,
)
from data_collector.agmarknet_scope import (
    PUNE_PIMPRI_ONION,
)


class TestDirectMandiDataCollector(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()

        self.config = Config(
            DUCKDB_PATH=Path(self.temp_dir.name)
            / "test.duckdb",
            PARQUET_DIR=Path(self.temp_dir.name)
            / "parquet",
            DATA_DIR=Path(self.temp_dir.name),
        )

        self.catalog = Mock()

        self.catalog.resolve_scope.return_value = (
            PUNE_PIMPRI_ONION
        )

        self.client = Mock()
        self.storage = Mock()

        self.collector = DirectMandiDataCollector(
            config=self.config,
            catalog=self.catalog,
            client=self.client,
            storage=self.storage,
        )

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_requires_explicit_series(self):
        filters = CollectionFilter(
            source="agmarknet-direct",
            start_date="2026-09-01",
            end_date="2026-09-30",
        )

        with self.assertRaises(ValueError):
            self.collector.collect(
                filters,
                save_db=False,
            )

    def test_rejects_legacy_source(self):
        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            source="some-other-source",
            start_date="2026-09-01",
            end_date="2026-09-30",
        )

        with self.assertRaises(ValueError):
            self.collector.collect(
                filters,
                save_db=False,
            )

    @patch(
        "data_collector.direct_collector.fetch_month_daily"
    )
    def test_collect_uses_catalog_scope(
        self,
        mock_fetch,
    ):
        mock_fetch.return_value = {
            "daily": __import__(
                "pandas"
            ).DataFrame(
                [
                    {
                        "arrival_date": "2026-09-10",
                        "state": "Maharashtra",
                        "district": "Pune",
                        "market": "Pune(Pimpri)",
                        "commodity": "Onion",
                        "variety": "Mixed",
                        "grade": "FAQ",
                        "arrival_quantity": 2.0,
                        "min_price": 1000.0,
                        "modal_price": 1500.0,
                        "max_price": 2000.0,
                        "price_unit": "Rs/Quintal",
                        "quantity_unit": "Metric Tonnes",
                        "source": "Agmarknet-direct",
                    }
                ]
            )
        }

        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune Pimpri",
            source="agmarknet-direct",
            start_date="2026-09-01",
            end_date="2026-09-30",
        )

        result = self.collector.collect(
            filters,
            save_db=False,
        )

        self.catalog.resolve_scope.assert_called_once_with(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune Pimpri",
        )

        self.assertEqual(
            result.valid_records,
            1,
        )

        mock_fetch.assert_called_once_with(
            year=2026,
            month=9,
            scope=PUNE_PIMPRI_ONION,
            client=self.client,
        )

    @patch(
        "data_collector.direct_collector.fetch_month_daily"
    )
    def test_date_range_filters_records(
        self,
        mock_fetch,
    ):
        import pandas as pd

        mock_fetch.return_value = {
            "daily": pd.DataFrame(
                [
                    {
                        "arrival_date": "2026-08-31",
                        "state": "Maharashtra",
                        "district": "Pune",
                        "market": "Pune(Pimpri)",
                        "commodity": "Onion",
                        "variety": "Mixed",
                        "grade": "FAQ",
                        "arrival_quantity": 1.0,
                        "min_price": 1000.0,
                        "modal_price": 1100.0,
                        "max_price": 1200.0,
                        "price_unit": "Rs/Quintal",
                        "quantity_unit": "Metric Tonnes",
                        "source": "Agmarknet-direct",
                    },
                    {
                        "arrival_date": "2026-09-10",
                        "state": "Maharashtra",
                        "district": "Pune",
                        "market": "Pune(Pimpri)",
                        "commodity": "Onion",
                        "variety": "Mixed",
                        "grade": "FAQ",
                        "arrival_quantity": 2.0,
                        "min_price": 1000.0,
                        "modal_price": 1500.0,
                        "max_price": 2000.0,
                        "price_unit": "Rs/Quintal",
                        "quantity_unit": "Metric Tonnes",
                        "source": "Agmarknet-direct",
                    },
                ]
            )
        }

        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            source="agmarknet-direct",
            start_date="2026-09-01",
            end_date="2026-09-15",
        )

        result = self.collector.collect(
            filters,
            save_db=False,
        )

        self.assertEqual(
            result.valid_records,
            1,
        )

        self.assertEqual(
            result.records[0].arrival_date,
            "2026-09-10",
        )


if __name__ == "__main__":
    unittest.main()