"""
Source-integrity and storage behavior tests for AGMARKNET-direct.

These tests cover:

    - canonical AGMARKNET-direct source provenance
    - same-source deduplication
    - query filtering by commodity/state/district/market/variety/grade
    - date filtering
    - CLI query-table rendering
    - arrival quantity and unit handling
    - per-series coverage statistics

No external HTTP/API calls are made.
"""

from __future__ import annotations

import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

import pandas as pd

from backend.demand_forecasting.data_collector.cli import (
    format_query_table,
)
from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.models import (
    MandiRecord,
)
from backend.demand_forecasting.data_collector.storage import (
    StorageEngine,
)


SOURCE = "Agmarknet-direct"


def make_storage(tmpdir: str) -> StorageEngine:
    """Create an isolated temporary StorageEngine."""
    return StorageEngine(
        Config(
            DUCKDB_PATH=Path(tmpdir) / "test.duckdb",
            PARQUET_DIR=Path(tmpdir) / "parquet",
            DATA_DIR=Path(tmpdir),
        )
    )


def make_record(
    *,
    source: str = SOURCE,
    arrival_date: str = "2026-08-27",
    state: str = "Maharashtra",
    district: str = "Nashik",
    market: str = "Lasalgaon",
    commodity: str = "Onion",
    variety: str = "Red",
    grade: str = "FAQ",
    min_price: float = 1000.0,
    modal_price: float = 1200.0,
    max_price: float = 1400.0,
    arrival_quantity: float | None = 207.2,
    quantity_unit: str | None = "Tonnes",
) -> MandiRecord:
    """Construct a canonical AGMARKNET-direct test record."""
    return MandiRecord(
        arrival_date=arrival_date,
        state=state,
        district=district,
        market=market,
        commodity=commodity,
        variety=variety,
        grade=grade,
        min_price=min_price,
        modal_price=modal_price,
        max_price=max_price,
        arrival_quantity=arrival_quantity,
        quantity_unit=quantity_unit,
        source=source,
    )


class TestStorageSourceIntegrity(unittest.TestCase):
    """AGMARKNET-direct provenance and deduplication tests."""

    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.storage = make_storage(
            self._tmp.name
        )

    def tearDown(self):
        self._tmp.cleanup()

    def test_source_is_preserved_as_agmarknet_direct(self):
        record = make_record()

        self.storage.save_records(
            [record],
            export_parquet=False,
        )

        df = self.storage.query_prices(
            source=SOURCE
        )

        self.assertEqual(
            len(df),
            1,
        )

        self.assertEqual(
            df.iloc[0]["source"],
            SOURCE,
        )

    def test_duplicate_records_same_source_dedupe(self):
        record = make_record()

        self.storage.save_records(
            [record],
            export_parquet=False,
        )

        self.storage.save_records(
            [record],
            export_parquet=False,
        )

        self.assertEqual(
            self.storage.get_summary_stats()[
                "total_records"
            ],
            1,
        )




class TestQueryCliFiltering(unittest.TestCase):
    """Query filtering against AGMARKNET-direct records."""

    def setUp(self):
        self._tmp = TemporaryDirectory()

        self.storage = make_storage(
            self._tmp.name
        )

        self.storage.save_records(
            [
                make_record(
                    arrival_date="2026-08-27",
                    state="Maharashtra",
                    district="Nashik",
                    market="Lasalgaon",
                    commodity="Onion",
                    variety="Red",
                    grade="FAQ",
                    min_price=1000.0,
                    modal_price=1200.0,
                    max_price=1400.0,
                    arrival_quantity=250.0,
                    quantity_unit="Tonnes",
                ),
                make_record(
                    arrival_date="2026-08-26",
                    state="Punjab",
                    district="Ludhiana",
                    market="Ludhiana",
                    commodity="Wheat",
                    variety="Dara",
                    grade="FAQ",
                    min_price=2275.0,
                    modal_price=2300.0,
                    max_price=2350.0,
                    arrival_quantity=120.0,
                    quantity_unit="Tonnes",
                ),
                make_record(
                    arrival_date="2026-08-28",
                    state="Maharashtra",
                    district="Nashik",
                    market="Nashik",
                    commodity="Onion",
                    variety="Red",
                    grade="Local",
                    min_price=3000.0,
                    modal_price=3200.0,
                    max_price=3400.0,
                    arrival_quantity=None,
                    quantity_unit=None,
                ),
            ],
            export_parquet=False,
        )

    def tearDown(self):
        self._tmp.cleanup()

    def test_filter_by_every_column(self):
        df = self.storage.query_prices(
            commodity="onion",
            state="maharashtra",
            district="nashik",
            market="lasalgaon",
            variety="red",
            grade="faq",
            source=SOURCE,
        )

        self.assertEqual(
            len(df),
            1,
        )

        self.assertEqual(
            df.iloc[0]["market"],
            "Lasalgaon",
        )

        self.assertEqual(
            df.iloc[0]["source"],
            SOURCE,
        )

    def test_filter_by_date_range(self):
        df = self.storage.query_prices(
            start_date="2026-08-27",
            end_date="2026-08-28",
        )

        self.assertEqual(
            len(df),
            2,
        )

        self.assertEqual(
            set(
                df["arrival_date"].dt.date
            ),
            {
                date(2026, 8, 27),
                date(2026, 8, 28),
            },
        )

    def test_grade_filter_separates_rows(self):
        faq = self.storage.query_prices(
            commodity="Onion",
            grade="FAQ",
        )

        local = self.storage.query_prices(
            commodity="Onion",
            grade="Local",
        )

        self.assertEqual(
            len(faq),
            1,
        )

        self.assertEqual(
            len(local),
            1,
        )

    def test_query_display_shows_quantity_and_unit(self):
        df = self.storage.query_prices(
            source=SOURCE,
            limit=10,
        )

        table = format_query_table(
            df
        )

        self.assertIn(
            "arrival_quantity",
            table,
        )

        self.assertIn(
            "quantity_unit",
            table,
        )

        self.assertIn(
            "120.0",
            table,
        )

        self.assertIn(
            "Tonnes",
            table,
        )

    def test_query_record_without_quantity(self):
        df = self.storage.query_prices(
            commodity="Onion",
            grade="Local",
        )

        self.assertEqual(
            len(df),
            1,
        )

        record = df.iloc[0]

        self.assertTrue(
            pd.isna(
                record["arrival_quantity"]
            )
        )

        self.assertTrue(
            pd.isna(
                record["quantity_unit"]
            )
        )

    def test_legacy_source_query_is_rejected(self):
        with self.assertRaises(ValueError):
            self.storage.query_prices(
                source="some-other-source"
            )



class TestCoverageStats(unittest.TestCase):
    """Coverage statistics for AGMARKNET-direct series."""

    def setUp(self):
        self._tmp = TemporaryDirectory()

        self.storage = make_storage(
            self._tmp.name
        )

        # Lasalgaon Onion:
        #   3 days
        #   2 varieties
        #   1 record without arrival quantity
        self.storage.save_records(
            [
                make_record(
                    arrival_date=d,
                    state="Maharashtra",
                    district="Nashik",
                    market="Lasalgaon",
                    commodity="Onion",
                    variety="Red",
                    grade="FAQ",
                    min_price=1000.0,
                    modal_price=1200.0,
                    max_price=1400.0,
                    arrival_quantity=250.0,
                    quantity_unit="Tonnes",
                )
                for d in (
                    "2026-08-26",
                    "2026-08-27",
                    "2026-08-28",
                )
            ]
            + [
                make_record(
                    arrival_date="2026-08-27",
                    state="Maharashtra",
                    district="Nashik",
                    market="Lasalgaon",
                    commodity="Onion",
                    variety="White",
                    grade="FAQ",
                    min_price=1100.0,
                    modal_price=1250.0,
                    max_price=1500.0,
                    arrival_quantity=None,
                    quantity_unit=None,
                )
            ],
            export_parquet=False,
        )

    def tearDown(self):
        self._tmp.cleanup()

    def test_coverage_stats_content(self):
        df = self.storage.get_coverage_stats(
            commodity="onion"
        )

        self.assertEqual(
            len(df),
            1,
        )

        row = df.iloc[0]

        self.assertEqual(
            str(row["first_date"]),
            "2026-08-26",
        )

        self.assertEqual(
            str(row["last_date"]),
            "2026-08-28",
        )

        self.assertEqual(
            row["span_days"],
            3,
        )

        self.assertEqual(
            row["obs_days"],
            3,
        )

        self.assertEqual(
            row["days_missing"],
            0,
        )

        self.assertEqual(
            row["pct_days_with_data"],
            100.0,
        )

        self.assertEqual(
            row["n_obs"],
            4,
        )

        self.assertEqual(
            row["n_varieties"],
            2,
        )

        self.assertEqual(
            row["n_grades"],
            1,
        )

        self.assertEqual(
            row["obs_with_qty"],
            3,
        )

        self.assertEqual(
            row["pct_with_qty"],
            75.0,
        )

        self.assertEqual(
            row["modal_reported"],
            4,
        )

        self.assertEqual(
            row["modal_missing"],
            0,
        )

        self.assertEqual(
            row["modal_imputed"],
            0,
        )

        sources = {
            str(x).strip()
            for x in row["sources"].split(",")
        }

        self.assertEqual(
            sources,
            {SOURCE},
        )

    def test_coverage_source_filter(self):
        df = self.storage.get_coverage_stats(
            commodity="onion",
            market="lasalgaon",
            source=SOURCE,
        )

        self.assertEqual(
            len(df),
            1,
        )

        self.assertEqual(
            int(df.iloc[0]["obs_days"]),
            3,
        )

    def test_legacy_coverage_source_is_rejected(self):
        with self.assertRaises(ValueError):
            self.storage.get_coverage_stats(
                commodity="onion",
                source="some-other-source",
            )

        with self.assertRaises(ValueError):
            self.storage.get_coverage_stats(
                commodity="onion",
                source="some-other-source",
            )


if __name__ == "__main__":
    unittest.main()