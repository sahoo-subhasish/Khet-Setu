"""Tests for AGMARKNET-direct historical backfill."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import duckdb
import pandas as pd

from data_collector.agmarknet_scope import (
    PUNE_PIMPRI_ONION,
)
from data_collector.backfill import (
    generate_month_chunks,
    run_backfill,
)


class TestGenerateMonthChunks(unittest.TestCase):
    def test_single_month_partial_range(self):
        self.assertEqual(
            generate_month_chunks(
                "2026-09-09",
                "2026-09-11",
            ),
            [
                ("2026-09-01", "2026-09-30"),
            ],
        )

    def test_cross_year_range(self):
        self.assertEqual(
            generate_month_chunks(
                "2025-12-20",
                "2026-02-05",
            ),
            [
                ("2025-12-01", "2025-12-31"),
                ("2026-01-01", "2026-01-31"),
                ("2026-02-01", "2026-02-28"),
            ],
        )

    def test_invalid_range(self):
        with self.assertRaises(ValueError):
            generate_month_chunks(
                "2026-09-11",
                "2026-09-09",
            )


class TestRunBackfillDirect(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()

        self.db = str(
            Path(self.tmp.name)
            / "test.duckdb"
        )

        con = duckdb.connect(
            self.db
        )

        con.execute(
            """
            CREATE TABLE daily_mandi_prices (
                arrival_date DATE,
                state VARCHAR,
                district VARCHAR,
                market VARCHAR,
                commodity VARCHAR,
                variety VARCHAR,
                grade VARCHAR,
                min_price DOUBLE,
                modal_price DOUBLE,
                max_price DOUBLE,
                arrival_quantity DOUBLE,
                price_unit VARCHAR,
                quantity_unit VARCHAR,
                source VARCHAR,
                retrieved_at TIMESTAMP,
                modal_price_type VARCHAR,
                state_raw VARCHAR,
                district_raw VARCHAR,
                market_raw VARCHAR,
                commodity_raw VARCHAR,
                variety_raw VARCHAR
            )
            """
        )

        con.close()

    def tearDown(self):
        self.tmp.cleanup()

    def _daily(self):
        return pd.DataFrame(
            [
                {
                    "arrival_date": "2026-09-09",
                    "state": "Maharashtra",
                    "district": "Pune",
                    "market": "Pune(Pimpri)",
                    "commodity": "Onion",
                    "variety": "Local",
                    "grade": "FAQ",
                    "arrival_quantity": 2.0,
                    "min_price": 2100.0,
                    "modal_price": 3400.0,
                    "max_price": 4700.0,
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
                    "variety": "Local",
                    "grade": "FAQ",
                    "arrival_quantity": 2.1,
                    "min_price": 3000.0,
                    "modal_price": 4000.0,
                    "max_price": 5000.0,
                    "price_unit": "Rs/Quintal",
                    "quantity_unit": "Metric Tonnes",
                    "source": "Agmarknet-direct",
                },
                {
                    "arrival_date": "2026-09-11",
                    "state": "Maharashtra",
                    "district": "Pune",
                    "market": "Pune(Pimpri)",
                    "commodity": "Onion",
                    "variety": "Local",
                    "grade": "FAQ",
                    "arrival_quantity": 3.3,
                    "min_price": 2500.0,
                    "modal_price": 3700.0,
                    "max_price": 4900.0,
                    "price_unit": "Rs/Quintal",
                    "quantity_unit": "Metric Tonnes",
                    "source": "Agmarknet-direct",
                },
            ]
        )

    @patch(
        "data_collector.backfill.AgmarknetCatalog"
    )
    @patch(
        "data_collector.backfill.AgmarknetClient"
    )
    @patch(
        "data_collector.backfill.fetch_month_daily"
    )
    def test_partial_month_is_trimmed_to_requested_range(
        self,
        mock_fetch,
        mock_client,
        mock_catalog,
    ):
        mock_catalog.return_value.resolve_scope.return_value = (
            PUNE_PIMPRI_ONION
        )

        mock_fetch.return_value = {
            "daily": self._daily(),
        }

        stats = run_backfill(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            db_path=self.db,
            pacing_seconds=0,
        )

        self.assertEqual(
            stats.chunks_total,
            1,
        )

        self.assertEqual(
            stats.chunks_done,
            1,
        )

        self.assertEqual(
            stats.chunks_failed,
            0,
        )

        self.assertEqual(
            stats.records_fetched,
            3,
        )

        mock_fetch.assert_called_once_with(
            year=2026,
            month=9,
            scope=PUNE_PIMPRI_ONION,
            client=mock_client.return_value,
        )

        con = duckdb.connect(
            self.db,
            read_only=True,
        )

        rows = con.execute(
            """
            SELECT arrival_date, source
            FROM daily_mandi_prices
            ORDER BY arrival_date
            """
        ).fetchall()

        con.close()

        self.assertEqual(
            len(rows),
            3,
        )

        self.assertTrue(
            all(
                row[1] == "Agmarknet-direct"
                for row in rows
            )
        )

    @patch(
        "data_collector.backfill.AgmarknetCatalog"
    )
    @patch(
        "data_collector.backfill.fetch_month_daily"
    )
    def test_empty_month_is_still_completed(
        self,
        mock_fetch,
        mock_catalog,
    ):
        mock_catalog.return_value.resolve_scope.return_value = (
            PUNE_PIMPRI_ONION
        )

        mock_fetch.return_value = {
            "daily": pd.DataFrame(),
        }

        stats = run_backfill(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            db_path=self.db,
            pacing_seconds=0,
        )

        self.assertEqual(
            stats.chunks_done,
            1,
        )

        self.assertEqual(
            stats.records_fetched,
            0,
        )

        self.assertEqual(
            stats.records_saved,
            0,
        )

    @patch(
        "data_collector.backfill.AgmarknetCatalog"
    )
    @patch(
        "data_collector.backfill.fetch_month_daily"
    )
    def test_repeat_run_is_resumable(
        self,
        mock_fetch,
        mock_catalog,
    ):
        mock_catalog.return_value.resolve_scope.return_value = (
            PUNE_PIMPRI_ONION
        )

        mock_fetch.return_value = {
            "daily": self._daily(),
        }

        first = run_backfill(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            db_path=self.db,
            pacing_seconds=0,
        )

        second = run_backfill(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            db_path=self.db,
            pacing_seconds=0,
        )

        self.assertEqual(
            first.chunks_done,
            1,
        )

        self.assertEqual(
            second.chunks_done,
            0,
        )

        self.assertEqual(
            second.chunks_skipped,
            1,
        )

        mock_fetch.assert_called_once()

    @patch(
        "data_collector.backfill.AgmarknetCatalog"
    )
    def test_missing_district_rejected(
        self,
        mock_catalog,
    ):
        with self.assertRaises(ValueError):
            run_backfill(
                commodity="Onion",
                state="Maharashtra",
                district="",
                market="Pune(Pimpri)",
                start_date="2026-09-09",
                end_date="2026-09-11",
                db_path=self.db,
            )


if __name__ == "__main__":
    unittest.main()