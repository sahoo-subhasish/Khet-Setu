"""
Comprehensive Unit Tests for Khet-Setu Mandi Data Collector.
"""

import unittest
from unittest.mock import patch, MagicMock
from datetime import datetime, timezone
import tempfile
from pathlib import Path
import pandas as pd
import duckdb

from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.models import MandiRecord, CollectionFilter, CollectionResult
from backend.demand_forecasting.data_collector.validator import MandiDataValidator
from backend.demand_forecasting.data_collector.storage import StorageEngine
from backend.demand_forecasting.data_collector.client_datagov import DataGovClient
from backend.demand_forecasting.data_collector.client_ceda import CedaAgmarknetClient
from backend.demand_forecasting.data_collector.collector import MandiDataCollector


class TestMandiDataValidator(unittest.TestCase):

    def test_clean_text(self):
        self.assertEqual(MandiDataValidator.clean_text("  maharashtra  "), "Maharashtra")
        self.assertEqual(MandiDataValidator.clean_text(None), "Unknown")
        self.assertEqual(MandiDataValidator.clean_text("N/A"), "Unknown")
        self.assertEqual(MandiDataValidator.clean_text("paddy(dhan)(common)"), "Paddy(Dhan)(Common)")

    def test_parse_date(self):
        self.assertEqual(MandiDataValidator.parse_date("28/08/2026"), "2026-08-28")
        self.assertEqual(MandiDataValidator.parse_date("2026-08-28"), "2026-08-28")
        self.assertEqual(MandiDataValidator.parse_date("28-08-2026"), "2026-08-28")
        self.assertEqual(MandiDataValidator.parse_date("28-Aug-2026"), "2026-08-28")
        self.assertIsNone(MandiDataValidator.parse_date("invalid_date"))

    def test_parse_float(self):
        self.assertEqual(MandiDataValidator.parse_float("2500"), 2500.0)
        self.assertEqual(MandiDataValidator.parse_float("Rs. 1,450.50"), 1450.5)
        self.assertEqual(MandiDataValidator.parse_float(1200), 1200.0)
        self.assertIsNone(MandiDataValidator.parse_float("NR"))
        self.assertIsNone(MandiDataValidator.parse_float("0"))

    def test_validate_and_clean_record_normal(self):
        raw = {
            "state": "Maharashtra",
            "district": "Pune",
            "market": "Pune APMC",
            "commodity": "Tomato",
            "variety": "Local",
            "arrival_date": "28/08/2026",
            "min_price": "1200",
            "modal_price": "1500",
            "max_price": "1800",
            "arrival_quantity": "50.5",
        }
        record, is_anomaly = MandiDataValidator.validate_and_clean_record(raw, source="test")
        self.assertIsNotNone(record)
        self.assertFalse(is_anomaly)
        self.assertEqual(record.arrival_date, "2026-08-28")
        self.assertEqual(record.state, "Maharashtra")
        self.assertEqual(record.min_price, 1200.0)
        self.assertEqual(record.modal_price, 1500.0)
        self.assertEqual(record.max_price, 1800.0)
        self.assertEqual(record.arrival_quantity, 50.5)

    def test_validate_price_inversion_correction(self):
        # Case where min > max
        raw = {
            "state": "Punjab",
            "district": "Ludhiana",
            "market": "Ludhiana",
            "commodity": "Wheat",
            "arrival_date": "2026-08-28",
            "min_price": "2600",
            "modal_price": "2400",
            "max_price": "2200",
        }
        record, is_anomaly = MandiDataValidator.validate_and_clean_record(raw, source="test")
        self.assertIsNotNone(record)
        self.assertTrue(is_anomaly)
        self.assertEqual(record.min_price, 2200.0)
        self.assertEqual(record.max_price, 2600.0)


class TestStorageEngine(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "test_mandi.duckdb"
        self.parquet_dir = Path(self.temp_dir.name) / "parquet"
        self.config = Config(
            DUCKDB_PATH=self.db_path,
            PARQUET_DIR=self.parquet_dir,
            DATA_DIR=Path(self.temp_dir.name),
        )
        self.storage = StorageEngine(self.config)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_save_and_query_records(self):
        records = [
            MandiRecord(
                arrival_date="2026-08-28",
                state="Maharashtra",
                district="Nashik",
                market="Lasalgaon",
                commodity="Onion",
                variety="Red",
                min_price=1200.0,
                modal_price=1500.0,
                max_price=1800.0,
                arrival_quantity=250.0,
                source="Agmarknet",
            ),
            MandiRecord(
                arrival_date="2026-08-28",
                state="Punjab",
                district="Khanna",
                market="Khanna",
                commodity="Wheat",
                variety="Dara",
                min_price=2275.0,
                modal_price=2300.0,
                max_price=2350.0,
                arrival_quantity=120.0,
                source="Agmarknet",
            ),
        ]

        inserted = self.storage.save_records(records, export_parquet=True)
        self.assertEqual(inserted, 2)

        # Test querying DuckDB
        df = self.storage.query_prices(commodity="Onion")
        self.assertEqual(len(df), 1)
        self.assertEqual(df.iloc[0]["market"], "Lasalgaon")
        self.assertEqual(df.iloc[0]["modal_price"], 1500.0)

        # Test Parquet partition file existence
        onion_parquet = self.parquet_dir / "commodity=Onion" / "year=2026" / "data.parquet"
        self.assertTrue(onion_parquet.exists())

        # Test Summary Stats
        stats = self.storage.get_summary_stats()
        self.assertEqual(stats["total_records"], 2)
        self.assertEqual(stats["unique_commodities"], 2)
        self.assertEqual(stats["unique_states"], 2)

    def test_idempotent_upsert(self):
        record = MandiRecord(
            arrival_date="2026-08-28",
            state="Maharashtra",
            district="Nashik",
            market="Lasalgaon",
            commodity="Onion",
            variety="Red",
            min_price=1200.0,
            modal_price=1500.0,
            max_price=1800.0,
            arrival_quantity=250.0,
            source="Agmarknet",
        )
        self.storage.save_records([record])
        
        # Save same record again with updated price
        record.modal_price = 1600.0
        self.storage.save_records([record])

        # Total count in DB must still be 1 (upserted, not duplicated)
        stats = self.storage.get_summary_stats()
        self.assertEqual(stats["total_records"], 1)

        df = self.storage.query_prices(commodity="Onion")
        self.assertEqual(df.iloc[0]["modal_price"], 1600.0)


class TestCollectorOrchestration(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.config = Config(
            DUCKDB_PATH=Path(self.temp_dir.name) / "test.duckdb",
            PARQUET_DIR=Path(self.temp_dir.name) / "parquet",
            DATA_DIR=Path(self.temp_dir.name),
        )
        self.collector = MandiDataCollector(self.config)

    def tearDown(self):
        self.temp_dir.cleanup()

    @patch.object(DataGovClient, "fetch_records")
    def test_collect_datagov_mock(self, mock_fetch):
        mock_record = MandiRecord(
            arrival_date="2026-08-28",
            state="Karnataka",
            district="Bangalore",
            market="Yeshwanthpur",
            commodity="Potato",
            variety="Jyoti",
            min_price=1800.0,
            modal_price=2000.0,
            max_price=2200.0,
            arrival_quantity=100.0,
            source="data.gov.in",
        )
        mock_fetch.return_value = ([mock_record], 0)

        result = self.collector.collect_latest(commodity="Potato", limit=10)
        self.assertEqual(result.valid_records, 1)
        self.assertEqual(result.status, "SUCCESS")
        self.assertIn("data.gov.in", result.sources_used)

        stats = self.collector.storage.get_summary_stats()
        self.assertEqual(stats["total_records"], 1)


if __name__ == "__main__":
    unittest.main()

