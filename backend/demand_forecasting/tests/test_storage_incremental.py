"""
Regression tests for incremental storage (Parquet + DuckDB).

Covers:
- Running the collector repeatedly never destroys previously collected
  historical data (the old export_to_parquet overwrote partition files).
- Saving the same dataset twice does not create duplicates.
- Records differing only by `grade` do not collide (primary key fix).
- Old-schema (PK without grade) databases migrate without data loss.
- DuckDB stays the canonical store; Parquet is a rebuildable derived export.
"""

import shutil
import tempfile
import unittest
import duckdb
import pandas as pd
from datetime import datetime, timezone
from pathlib import Path

from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.models import MandiRecord
from backend.demand_forecasting.data_collector.storage import StorageEngine

IDENTITY_COLS = [
    "arrival_date", "state", "district", "market",
    "commodity", "variety", "grade", "source",
]


def make_record(**overrides) -> MandiRecord:
    base = dict(
        arrival_date="2026-08-27",
        state="Maharashtra",
        district="Nashik",
        market="Lasalgaon",
        commodity="Onion",
        variety="Red",
        grade="FAQ",
        min_price=1200.0,
        modal_price=1500.0,
        max_price=1800.0,
        arrival_quantity=250.0,
        source="Agmarknet",
    )
    base.update(overrides)
    return MandiRecord(**base)


def dataset_a():
    """Two Onion rows -> partition commodity=Onion/year=2026."""
    return [make_record(arrival_date="2026-08-27"), make_record(arrival_date="2026-08-28")]


def dataset_b():
    """Tomato row -> partition commodity=Tomato/year=2026."""
    return [
        make_record(
            arrival_date="2026-08-29", commodity="Tomato",
            min_price=1000.0, modal_price=1200.0, max_price=1400.0,
        )
    ]


def pq_read(path: Path) -> pd.DataFrame:
    import pyarrow.parquet as pq
    return pq.read_table(str(path)).to_pandas()


class StorageTestBase(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.config = Config(
            DUCKDB_PATH=Path(self.temp_dir.name) / "test.duckdb",
            PARQUET_DIR=Path(self.temp_dir.name) / "parquet",
            DATA_DIR=Path(self.temp_dir.name),
        )
        # Subclasses create StorageEngine themselves (the migration test needs
        # to construct a legacy-schema DB first).

    def tearDown(self):
        self.temp_dir.cleanup()


class TestParquetIncrementalStorage(StorageTestBase):

    def setUp(self):
        super().setUp()
        self.storage = StorageEngine(self.config)

    def test_incremental_saves_preserve_history(self):
        """1) Save A. 2) Save B later. 3) Read Parquet. 4) A and B both present."""
        self.storage.save_records(dataset_a(), export_parquet=True)
        self.storage.save_records(dataset_b(), export_parquet=True)

        df = self.storage.read_parquet_dataset()

        self.assertEqual(len(df), 3)
        self.assertIn("Onion", set(df["commodity"]))
        self.assertIn("Tomato", set(df["commodity"]))
        dates = {str(d) for d in df["arrival_date"]}
        self.assertIn("2026-08-27", dates)
        self.assertIn("2026-08-29", dates)

        # The canonical DuckDB store agrees with the derived export.
        stats = self.storage.get_summary_stats()
        self.assertEqual(stats["total_records"], 3)

    def test_same_partition_incremental_merge(self):
        """Multiple runs writing the same partition must accumulate, not overwrite."""
        self.storage.save_records(dataset_a(), export_parquet=True)
        partition_file = (
            self.config.PARQUET_DIR / "commodity=Onion" / "year=2026" / "data.parquet"
        )
        self.assertTrue(partition_file.exists())
        self.assertEqual(len(pq_read(partition_file)), 2)

        # A later run fetches another Onion row for the SAME partition.
        self.storage.save_records([make_record(arrival_date="2026-08-29")], export_parquet=True)
        self.assertEqual(len(pq_read(partition_file)), 3)

        # And re-running with A again still leaves exactly 3 rows.
        self.storage.save_records(dataset_a(), export_parquet=True)
        self.assertEqual(len(pq_read(partition_file)), 3)

    def test_saving_same_dataset_twice_creates_no_duplicates(self):
        a = dataset_a()
        self.storage.save_records(a, export_parquet=True)
        self.storage.save_records(a, export_parquet=True)

        df = self.storage.read_parquet_dataset()
        self.assertEqual(len(df), 2)
        self.assertFalse(df.duplicated(subset=IDENTITY_COLS).any())

    def test_updated_record_replaces_not_duplicates(self):
        rec = make_record()
        self.storage.save_records([rec], export_parquet=True)

        rec.modal_price = 1600.0
        rec.retrieved_at = datetime.now(timezone.utc).isoformat()
        self.storage.save_records([rec], export_parquet=True)

        df = self.storage.read_parquet_dataset()
        self.assertEqual(len(df), 1)
        self.assertEqual(float(df.iloc[0]["modal_price"]), 1600.0)
        self.assertEqual(self.storage.get_summary_stats()["total_records"], 1)

    def test_rebuild_from_db_restores_full_dataset(self):
        """Parquet is derived: a full rebuild from DuckDB restores everything."""
        self.storage.save_records(dataset_a() + dataset_b(), export_parquet=True)
        for partition in self.config.PARQUET_DIR.glob("commodity=*"):
            shutil.rmtree(partition)
        self.assertEqual(len(self.storage.read_parquet_dataset()), 0)

        self.storage.rebuild_parquet_from_db()
        df = self.storage.read_parquet_dataset()
        self.assertEqual(len(df), 3)
        self.assertEqual(self.storage.get_summary_stats()["total_records"], 3)

    def test_repeated_full_collector_runs_are_idempotent(self):
        """End-to-end: repeated collection of the same records never corrupts data."""
        records = dataset_a() + dataset_b()
        for _ in range(3):
            self.storage.save_records(records, export_parquet=True)
        stats = self.storage.get_summary_stats()
        self.assertEqual(stats["total_records"], 3)
        df = self.storage.read_parquet_dataset()
        self.assertEqual(len(df), 3)
        self.assertFalse(df.duplicated(subset=IDENTITY_COLS).any())


class TestGradeInPrimaryKey(StorageTestBase):

    def setUp(self):
        super().setUp()
        self.storage = StorageEngine(self.config)

    def test_grade_difference_does_not_collide(self):
        """Same day/market/commodity/variety but different grades -> both stored."""
        rec_faq = make_record(grade="FAQ", modal_price=1500.0)
        rec_local = make_record(grade="Local", modal_price=1550.0)
        self.storage.save_records([rec_faq, rec_local], export_parquet=True)

        self.assertEqual(self.storage.get_summary_stats()["total_records"], 2)
        df = self.storage.query_prices(commodity="Onion")
        self.assertEqual(len(df), 2)
        self.assertEqual(set(df["grade"]), {"FAQ", "Local"})

    def test_composite_key_includes_grade(self):
        self.assertNotEqual(
            make_record(grade="FAQ").composite_key,
            make_record(grade="Local").composite_key,
        )


class TestSchemaMigration(StorageTestBase):

    OLD_SCHEMA_SQL = """
        CREATE TABLE daily_mandi_prices (
            arrival_date DATE, state VARCHAR, district VARCHAR, market VARCHAR,
            commodity VARCHAR, variety VARCHAR, grade VARCHAR,
            min_price DOUBLE, modal_price DOUBLE, max_price DOUBLE,
            arrival_quantity DOUBLE, price_unit VARCHAR, quantity_unit VARCHAR,
            source VARCHAR, retrieved_at TIMESTAMP WITH TIME ZONE,
            PRIMARY KEY (arrival_date, state, district, market, commodity, variety, source)
        );
    """

    def _insert_old_row(self, con, grade, modal_price):
        con.execute(
            """
            INSERT INTO daily_mandi_prices (
                arrival_date, state, district, market, commodity, variety, grade,
                min_price, modal_price, max_price, arrival_quantity,
                price_unit, quantity_unit, source, retrieved_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                datetime.strptime("2026-08-27", "%Y-%m-%d").date(),
                "Maharashtra", "Nashik", "Lasalgaon", "Onion", "Red", grade,
                1200.0, modal_price, 1800.0, 250.0,
                "Rs/Quintal", "Tonnes", "Agmarknet", datetime.now(timezone.utc),
            ],
        )

    def test_old_schema_migrates_and_preserves_rows(self):
        """
        A DB with the pre-grade PK migrates without losing rows, and the new
        schema can store grade-distinct rows that the old key made impossible
        (under the old key the collector's INSERT OR REPLACE silently
        overwrote one grade with another).
        """
        con = duckdb.connect(str(self.config.DUCKDB_PATH))
        con.execute(self.OLD_SCHEMA_SQL)
        # Proof of the old bug: the second row (same identity, other grade)
        # cannot even be inserted under the old PK.
        self._insert_old_row(con, grade="FAQ", modal_price=1500.0)
        with self.assertRaises(duckdb.ConstraintException):
            self._insert_old_row(con, grade="Local", modal_price=1550.0)
        con.close()

        StorageEngine(self.config)  # triggers migration in _init_db

        con = duckdb.connect(str(self.config.DUCKDB_PATH))
        info = con.execute("PRAGMA table_info('daily_mandi_prices')").fetchall()
        migrated = con.execute(
            "SELECT grade, modal_price, modal_price_type FROM daily_mandi_prices"
        ).fetchall()
        con.close()

        # The historical row survived migration, with legacy defaults applied.
        self.assertEqual(migrated, [("FAQ", 1500.0, "reported")])

        pk_cols = {row[1] for row in info if row[5]}
        self.assertIn("grade", pk_cols)
        all_cols = {row[1] for row in info}
        for col in ("modal_price_type", "state_raw", "commodity_raw", "variety_raw"):
            self.assertIn(col, all_cols)

        # And the migrated DB now stores both grades side by side.
        storage = StorageEngine(self.config)
        storage.save_records([
            make_record(grade="FAQ", modal_price=1500.0),
            make_record(grade="Local", modal_price=1550.0),
        ], export_parquet=False)
        self.assertEqual(storage.get_summary_stats()["total_records"], 2)


if __name__ == "__main__":
    unittest.main()
