"""Tests for AGMARKNET-direct incremental ingestion."""

from __future__ import annotations

import os
import tempfile
import unittest
from unittest import mock

import duckdb

from data_collector.agmarknet_incremental import (
    SOURCE,
    daily_from_records,
    fetch_month_daily,
    update_month,
)
from data_collector.agmarknet_scope import (
    PUNE_PIMPRI_ONION,
)
from data_collector.models import MandiRecord


class TestDailyAggregation(unittest.TestCase):
    def test_exact_duplicates_are_removed(self):
        rows = [
            {
                "arrival_date": "2026-09-05",
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Pimpri)",
                "commodity": "Onion",
                "variety": "Local",
                "grade": "FAQ",
                "arrival_quantity": 2.0,
                "min_price": 1000.0,
                "modal_price": 1200.0,
                "max_price": 1400.0,
                "price_unit": "Rs/Quintal",
                "quantity_unit": "Metric Tonnes",
            },
            {
                "arrival_date": "2026-09-05",
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Pimpri)",
                "commodity": "Onion",
                "variety": "Local",
                "grade": "FAQ",
                "arrival_quantity": 2.0,
                "min_price": 1000.0,
                "modal_price": 1200.0,
                "max_price": 1400.0,
                "price_unit": "Rs/Quintal",
                "quantity_unit": "Metric Tonnes",
            },
        ]

        out = daily_from_records(rows)

        self.assertEqual(len(out), 1)
        self.assertEqual(
            out.iloc[0]["arrival_quantity"],
            2.0,
        )
        self.assertEqual(
            out.iloc[0]["modal_price"],
            1200.0,
        )
        self.assertEqual(
            out.attrs["exact_duplicate_rows_removed"],
            1,
        )

    def test_multiple_varieties_use_arrival_weighted_modal(self):
        rows = [
            {
                "arrival_date": "2026-09-05",
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Pimpri)",
                "commodity": "Onion",
                "variety": "Local",
                "grade": "FAQ",
                "arrival_quantity": 1.0,
                "min_price": 900.0,
                "modal_price": 1200.0,
                "max_price": 1500.0,
                "price_unit": "Rs/Quintal",
                "quantity_unit": "Metric Tonnes",
            },
            {
                "arrival_date": "2026-09-05",
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Pimpri)",
                "commodity": "Onion",
                "variety": "FAQ",
                "grade": "FAQ",
                "arrival_quantity": 3.0,
                "min_price": 1000.0,
                "modal_price": 1400.0,
                "max_price": 1700.0,
                "price_unit": "Rs/Quintal",
                "quantity_unit": "Metric Tonnes",
            },
        ]

        out = daily_from_records(rows)

        self.assertEqual(len(out), 1)
        self.assertAlmostEqual(
            out.iloc[0]["arrival_quantity"],
            4.0,
        )
        self.assertAlmostEqual(
            out.iloc[0]["modal_price"],
            1350.0,
        )
        self.assertEqual(
            out.iloc[0]["variety"],
            "Mixed",
        )

    def test_missing_arrivals_use_max_arrival_row_for_modal(self):
        rows = [
            {
                "arrival_date": "2026-09-05",
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Pimpri)",
                "commodity": "Onion",
                "variety": "Local",
                "grade": "FAQ",
                "arrival_quantity": None,
                "min_price": 900.0,
                "modal_price": 1100.0,
                "max_price": 1500.0,
                "price_unit": "Rs/Quintal",
                "quantity_unit": "Metric Tonnes",
            },
            {
                "arrival_date": "2026-09-05",
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Pimpri)",
                "commodity": "Onion",
                "variety": "FAQ",
                "grade": "FAQ",
                "arrival_quantity": 3.0,
                "min_price": 1000.0,
                "modal_price": 1300.0,
                "max_price": 1700.0,
                "price_unit": "Rs/Quintal",
                "quantity_unit": "Metric Tonnes",
            },
        ]

        out = daily_from_records(rows)

        self.assertEqual(
            out.iloc[0]["modal_price"],
            1300.0,
        )
        self.assertEqual(
            out.iloc[0]["arrival_quantity"],
            3.0,
        )

    def test_empty_input_produces_no_rows(self):
        out = daily_from_records([])

        self.assertTrue(out.empty)
        self.assertEqual(
            list(out.columns),
            [
                "arrival_date",
                "state",
                "district",
                "market",
                "commodity",
                "variety",
                "grade",
                "arrival_quantity",
                "min_price",
                "modal_price",
                "max_price",
                "price_unit",
                "quantity_unit",
                "source",
                "n_raw_rows",
            ],
        )


class TestFetchMonthDaily(unittest.TestCase):
    def test_scope_is_passed_to_client_and_metadata_is_stamped(self):
        payload = {
            "markets": [
                {
                    "marketName": "Pune(Pimpri)",
                    "dates": [
                        {
                            "arrivalDate": "05/09/2026",
                            "data": [
                                {
                                    "arrivals": 2.5,
                                    "variety": "Local",
                                    "minimumPrice": 1600,
                                    "modalPrice": 2700,
                                    "maximumPrice": 3800,
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        client = mock.Mock()
        client.fetch_month.return_value = payload

        result = fetch_month_daily(
            2026,
            9,
            scope=PUNE_PIMPRI_ONION,
            client=client,
        )

        client.fetch_month.assert_called_once_with(
            2026,
            9,
            scope=PUNE_PIMPRI_ONION,
        )

        self.assertEqual(
            result["n_raw_fetched"],
            1,
        )
        self.assertEqual(
            result["n_market"],
            1,
        )
        self.assertEqual(
            result["n_canonical"],
            1,
        )

        row = result["daily"].iloc[0]

        self.assertEqual(
            row["state"],
            "Maharashtra",
        )
        self.assertEqual(
            row["district"],
            "Pune",
        )
        self.assertEqual(
            row["commodity"],
            "Onion",
        )
        self.assertEqual(
            row["market"],
            "Pune(Pimpri)",
        )
        self.assertEqual(
            row["source"],
            SOURCE,
        )

    def test_other_market_is_excluded(self):
        payload = {
            "markets": [
                {
                    "marketName": "Mumbai",
                    "dates": [
                        {
                            "arrivalDate": "05/09/2026",
                            "data": [
                                {
                                    "arrivals": 2.5,
                                    "variety": "Local",
                                    "minimumPrice": 1600,
                                    "modalPrice": 2700,
                                    "maximumPrice": 3800,
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        client = mock.Mock()
        client.fetch_month.return_value = payload

        result = fetch_month_daily(
            2026,
            9,
            scope=PUNE_PIMPRI_ONION,
            client=client,
        )

        self.assertEqual(
            result["n_market"],
            0,
        )
        self.assertTrue(
            result["daily"].empty
        )


class FakeStorage:
    def __init__(self):
        self.calls = []

    def save_records(
        self,
        records,
        export_parquet=True,
    ):
        self.calls.append(
            (
                list(records),
                export_parquet,
            )
        )
        return len(records)


class TestUpdateMonth(unittest.TestCase):
    def test_update_month_saves_direct_records(self):
        client = mock.Mock()
        client.fetch_month.return_value = {
            "markets": [
                {
                    "marketName": "Pune(Pimpri)",
                    "dates": [
                        {
                            "arrivalDate": "05/09/2026",
                            "data": [
                                {
                                    "arrivals": 2.0,
                                    "variety": "Local",
                                    "minimumPrice": 1000.0,
                                    "modalPrice": 1200.0,
                                    "maximumPrice": 1400.0,
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        storage = FakeStorage()

        result = update_month(
            2026,
            9,
            scope=PUNE_PIMPRI_ONION,
            client=client,
            storage=storage,
            export_parquet=False,
        )

        self.assertEqual(
            result["n_saved"],
            1,
        )
        self.assertEqual(
            len(storage.calls),
            1,
        )
        self.assertFalse(
            storage.calls[0][1]
        )

        saved = storage.calls[0][0][0]

        self.assertIsInstance(
            saved,
            MandiRecord,
        )
        self.assertEqual(
            saved.source,
            "Agmarknet-direct",
        )
        self.assertEqual(
            saved.market,
            "Pune(Pimpri)",
        )

    def test_update_month_empty_response_saves_nothing(self):
        client = mock.Mock()
        client.fetch_month.return_value = {
            "markets": []
        }

        storage = FakeStorage()

        result = update_month(
            2026,
            9,
            scope=PUNE_PIMPRI_ONION,
            client=client,
            storage=storage,
            export_parquet=False,
        )

        self.assertEqual(
            result["n_saved"],
            0,
        )
        self.assertEqual(
            storage.calls,
            [],
        )


class TestAgmarknetScopeSafety(unittest.TestCase):
    def test_verified_scope_values(self):
        self.assertEqual(
            PUNE_PIMPRI_ONION.commodity_id,
            23,
        )
        self.assertEqual(
            PUNE_PIMPRI_ONION.state_id,
            20,
        )
        self.assertEqual(
            PUNE_PIMPRI_ONION.district_id,
            364,
        )
        self.assertEqual(
            PUNE_PIMPRI_ONION.market,
            "Pune(Pimpri)",
        )


if __name__ == "__main__":
    unittest.main()