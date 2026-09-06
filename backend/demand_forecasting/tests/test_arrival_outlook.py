"""Focused tests for the daily expected-arrival outlook."""

from __future__ import annotations

import os
import tempfile
import unittest
from datetime import date, timedelta
import sys


import duckdb

sys.path.insert(
    0,
    os.path.join(os.path.dirname(__file__), ".."),
)

from backend.demand_forecasting.forecasting.arrival_outlook import (
    build_arrival_outlook,
)


def _create_db(path: str, rows: list[tuple]) -> None:
    con = duckdb.connect(path)

    con.execute(
        """
        CREATE TABLE daily_mandi_prices (
            arrival_date DATE,
            commodity VARCHAR,
            state VARCHAR,
            district VARCHAR,
            market VARCHAR,
            variety VARCHAR,
            grade VARCHAR,
            min_price DOUBLE,
            modal_price DOUBLE,
            max_price DOUBLE,
            arrival_quantity DOUBLE,
            price_unit VARCHAR,
            quantity_unit VARCHAR,
            modal_price_type VARCHAR,
            source VARCHAR
        )
        """
    )

    con.executemany(
        """
        INSERT INTO daily_mandi_prices VALUES
        (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rows,
    )

    con.close()


def _row(day: date, quantity: float) -> tuple:
    return (
        day,
        "Onion",
        "Maharashtra",
        "Pune",
        "Pune(Pimpri)",
        "All",
        "All",
        900.0,
        1000.0,
        1100.0,
        quantity,
        "Rs/Quintal",
        "Metric Tonnes",
        "reported",
        "agmarknet-direct",
    )


class TestArrivalOutlook(unittest.TestCase):

    def test_sparse_history_scales_trend_by_calendar_days(self):
        level = 1000.0
        recent = 1500.0
        previous = 1000.0

        from backend.demand_forecasting.forecasting.arrival_outlook import (
    _bounded_trend,
)

        trend = _bounded_trend(
            level=level,
            recent=recent,
            previous=previous,
            elapsed_days=50,
        )

        self.assertAlmostEqual(trend, 10.0)
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = os.path.join(self.tmp.name, "arrival.duckdb")

    def tearDown(self):
        self.tmp.cleanup()

    def _build_daily_history(self, days: int = 70):
        start = date(2026, 1, 1)
        rows = []

        for i in range(days):
            day = start + timedelta(days=i)
            quantity = 500.0 - (i * 3.0)
            rows.append(_row(day, quantity))

        _create_db(self.db, rows)
        return start + timedelta(days=days - 1)

    def test_returns_exactly_seven_future_dates(self):
        last_date = self._build_daily_history()

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        self.assertIsNotNone(result)
        self.assertEqual(len(result["forecast"]), 7)

        expected_dates = [
            (last_date + timedelta(days=i)).strftime("%Y-%m-%d")
            for i in range(1, 8)
        ]

        actual_dates = [
            item["date"]
            for item in result["forecast"]
        ]

        self.assertEqual(actual_dates, expected_dates)

    def test_forecasts_are_numeric_and_non_negative(self):
        self._build_daily_history()

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        values = [
            item["expected_quantity"]
            for item in result["forecast"]
        ]

        self.assertTrue(all(isinstance(v, (int, float)) for v in values))
        self.assertTrue(all(v >= 0 for v in values))

    def test_forecast_can_vary_from_day_to_day(self):
        last_date = self._build_daily_history()

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        values = [
            item["expected_quantity"]
            for item in result["forecast"]
        ]

        self.assertGreater(len(set(values)), 1)
        self.assertEqual(
            result["latest_observed"]["date"],
            last_date.strftime("%Y-%m-%d"),
        )

    def test_direction_matches_generated_forecast_path(self):
        self._build_daily_history()

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        first = result["forecast"][0]["expected_quantity"]
        last = result["forecast"][-1]["expected_quantity"]

        self.assertLess(last, first)
        self.assertEqual(result["direction"], "decreasing")

    def test_sparse_history_falls_back_without_crashing(self):
        start = date(2026, 1, 1)
        rows = []

        for i in range(8):
            rows.append(
                _row(
                    start + timedelta(days=i * 7),
                    300.0 + i,
                )
            )

        _create_db(self.db, rows)

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        self.assertIsNotNone(result)
        self.assertEqual(len(result["forecast"]), 7)

        values = [
            item["expected_quantity"]
            for item in result["forecast"]
        ]

        self.assertTrue(all(v >= 0 for v in values))

    def test_no_future_leakage_with_historical_cutoff(self):
        cutoff = date(2026, 3, 1)

        rows = []

        # History before cutoff.
        for i in range(30):
            day = cutoff - timedelta(days=30 - i)
            rows.append(_row(day, 500.0 + i))

        # Deliberately extreme future values. These must not affect a
        # forecast produced with max_date=cutoff.
        for i in range(10):
            day = cutoff + timedelta(days=i + 1)
            rows.append(_row(day, 10000.0 + i * 1000))

        _create_db(self.db, rows)

        result_with_future_rows = build_arrival_outlook(
            self.db,
            horizon_days=7,
            max_date=cutoff,
        )

        # Build a second DB containing only pre-cutoff observations.
        db_without_future = os.path.join(
            self.tmp.name,
            "historical_only.duckdb",
        )

        historical_rows = [
            row for row in rows
            if row[0] <= cutoff
        ]

        _create_db(db_without_future, historical_rows)

        result_without_future_rows = build_arrival_outlook(
            db_without_future,
            horizon_days=7,
        )

        self.assertEqual(
            result_with_future_rows["forecast"],
            result_without_future_rows["forecast"],
        )

    def test_unavailable_when_too_few_observations(self):
        start = date(2026, 1, 1)

        rows = [
            _row(start + timedelta(days=i), 200.0 + i)
            for i in range(7)
        ]

        _create_db(self.db, rows)

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        self.assertIsNone(result)

    def test_observed_and_expected_are_separate(self):
        self._build_daily_history()

        result = build_arrival_outlook(
            self.db,
            horizon_days=7,
        )

        self.assertIn("latest_observed", result)
        self.assertIn("forecast", result)

        self.assertIsInstance(
            result["latest_observed"],
            dict,
        )

        self.assertIsInstance(
            result["forecast"],
            list,
        )

        self.assertIn("quantity", result["latest_observed"])
        self.assertIn("date", result["latest_observed"])

        self.assertIn("expected_quantity", result["forecast"][0])
        self.assertIn("date", result["forecast"][0])


if __name__ == "__main__":
    unittest.main()