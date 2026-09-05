"""Focused tests: AGMARKNET CSV -> existing storage layer integration.

Verifies insert/read-back, source provenance, idempotent re-import, and
that pre-existing CEDA rows remain untouched. Mocked HTTP not needed: no
API calls (local CSV only).
"""

import os
import sys
import tempfile
import unittest
from pathlib import Path

import duckdb
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.demand_forecasting.data_collector.config import Config  # noqa: E402
from backend.demand_forecasting.data_collector.models import MandiRecord  # noqa: E402
from backend.demand_forecasting.data_collector.storage import StorageEngine  # noqa: E402
from backend.demand_forecasting.data_collector.agmarknet_ingest import (  # noqa: E402
    SOURCE, import_agmarknet_csv, records_from_canonical,
)


def _canonical_df():
    return pd.DataFrame([
        {"arrival_date": "2026-01-01", "state": "Maharashtra",
         "district": "Pune", "market": "Pune(Pimpri)", "commodity": "Onion",
         "variety": "Local", "arrival_quantity": 2.5, "min_price": 1500.0,
         "modal_price": 2750.0, "max_price": 4000.0,
         "price_unit": "Rs/Quintal", "quantity_unit": "Metric Tonnes",
         "source": SOURCE, "n_raw_rows": 1},
        {"arrival_date": "2026-01-02", "state": "Maharashtra",
         "district": "Pune", "market": "Pune(Pimpri)", "commodity": "Onion",
         "variety": "Mixed", "arrival_quantity": 4.0, "min_price": 900.0,
         "modal_price": 1350.0, "max_price": 1700.0,
         "price_unit": "Rs/Quintal", "quantity_unit": "Metric Tonnes",
         "source": SOURCE, "n_raw_rows": 2},
    ])


class TestAgmarknetIngest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.config = Config(
            DUCKDB_PATH=Path(self.temp.name) / "test.duckdb",
            PARQUET_DIR=Path(self.temp.name) / "parquet",
            DATA_DIR=Path(self.temp.name),
        )
        self.storage = StorageEngine(self.config)
        # pre-existing CEDA row that must survive the import untouched
        ceda = MandiRecord(
            arrival_date="2026-01-01", state="Maharashtra", district="Pune",
            market="Pune(Pimpri)", commodity="Onion", variety="Local",
            grade="FAQ", min_price=1500.0, modal_price=2800.0,
            max_price=4100.0, arrival_quantity=2.6,
            source="Agmarknet-CEDA", modal_price_type="reported")
        self.storage.save_records([ceda], export_parquet=False)

    def tearDown(self):
        self.temp.cleanup()

    def test_insert_and_readback_with_provenance(self):
        recs = records_from_canonical(_canonical_df())
        self.assertEqual(len(recs), 2)
        self.assertTrue(all(r.source == SOURCE for r in recs))
        n = self.storage.save_records(recs, export_parquet=False)
        rows = self.storage.query_prices(source=SOURCE)
        self.assertEqual(len(rows), 2)
        row = rows[rows["arrival_date"].astype(str) == "2026-01-02"].iloc[0]
        self.assertEqual(row["source"], SOURCE)
        self.assertEqual(row["modal_price"], 1350.0)
        self.assertEqual(row["arrival_quantity"], 4.0)
        self.assertEqual(row["variety"], "Mixed")

    def test_repeated_import_is_idempotent(self):
        recs = records_from_canonical(_canonical_df())
        self.storage.save_records(recs, export_parquet=False)
        self.storage.save_records(recs, export_parquet=False)
        rows = self.storage.query_prices(source=SOURCE)
        self.assertEqual(len(rows), 2)  # no duplicates on re-import

    def test_ceda_data_remains_intact(self):
        self.storage.save_records(records_from_canonical(_canonical_df()),
                                  export_parquet=False)
        ceda = self.storage.query_prices(source="Agmarknet-CEDA")
        self.assertEqual(len(ceda), 1)
        row = ceda.iloc[0]
        self.assertEqual(row["modal_price"], 2800.0)
        self.assertEqual(row["arrival_quantity"], 2.6)
        # same date/market coexists under two distinct sources
        both = self.storage.query_prices(commodity="Onion")
        self.assertEqual(len(both), 3)

    def test_import_agmarknet_csv_end_to_end(self):
        # tiny synthetic raw CSV in the real raw format
        import csv
        raw_path = Path(self.temp.name) / "raw.csv"
        cols = ["date", "market", "commodity", "variety", "arrival_qty_mt",
                "min_price_rs_quintal", "max_price_rs_quintal",
                "modal_price_rs_quintal"]
        with open(raw_path, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader()
            w.writerow({"date": "01/09/2026", "market": "Pune(Pimpri)",
                        "commodity": "Onion", "variety": "Local",
                        "arrival_qty_mt": "2.5", "min_price_rs_quintal": "1500",
                        "max_price_rs_quintal": "4000",
                        "modal_price_rs_quintal": "2750"})
        result = import_agmarknet_csv(str(raw_path), storage=self.storage,
                                      export_parquet=False)
        self.assertEqual(result["n_canonical"], 1)
        self.assertEqual(result["n_saved"], 1)
        rows = self.storage.query_prices(source=SOURCE)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows.iloc[0]["modal_price"], 2750.0)


if __name__ == "__main__":
    unittest.main()
