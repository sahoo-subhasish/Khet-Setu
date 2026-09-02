"""Deterministic tests for the resumable historical backfill module.

No live API calls: MandiDataCollector / clients are monkeypatched.
"""

import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

import duckdb
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from data_collector.backfill import (  # noqa: E402
    generate_date_chunks, run_backfill, rank_candidate_markets,
    verify_backfill,
)


class TestChunkGeneration(unittest.TestCase):
    def test_exact_chunks(self):
        chunks = generate_date_chunks("2021-01-01", "2021-01-30", chunk_days=15)
        self.assertEqual(chunks, [("2021-01-01", "2021-01-15"),
                                  ("2021-01-16", "2021-01-30")])

    def test_remainder_chunk(self):
        chunks = generate_date_chunks("2021-01-01", "2021-01-20", chunk_days=15)
        self.assertEqual(chunks[-1], ("2021-01-16", "2021-01-20"))

    def test_single_day_range(self):
        self.assertEqual(generate_date_chunks("2021-01-01", "2021-01-01", 7),
                         [("2021-01-01", "2021-01-01")])

    def test_no_gaps_or_overlaps(self):
        chunks = generate_date_chunks("2021-01-01", "2021-12-31", 11)
        self.assertEqual(len(chunks), 34)
        for (a1, b1), (a2, b2) in zip(chunks, chunks[1:]):
            self.assertEqual(
                a2, (pd.Timestamp(b1) + pd.Timedelta(days=1)).strftime("%Y-%m-%d"))
        self.assertEqual(chunks[0][0], "2021-01-01")
        self.assertEqual(chunks[-1][1], "2021-12-31")

    def test_invalid_ranges(self):
        with self.assertRaises(ValueError):
            generate_date_chunks("2021-02-01", "2021-01-01", 10)
        with self.assertRaises(ValueError):
            generate_date_chunks("2021-01-01", "2021-01-02", 0)


def _init_db(path):
    con = duckdb.connect(path)
    con.execute("""
        CREATE TABLE IF NOT EXISTS daily_mandi_prices (
            arrival_date DATE, commodity VARCHAR, state VARCHAR,
            district VARCHAR, market VARCHAR, variety VARCHAR, grade VARCHAR,
            min_price DOUBLE, max_price DOUBLE, modal_price DOUBLE,
            arrival_quantity DOUBLE, modal_price_type VARCHAR, source VARCHAR
        )
    """)
    return con


class _FakeCollectorMixin:
    """Shared monkeypatch helpers; no live APIs are ever contacted."""

    def _patch(self, records_by_chunk, fail_chunks=()):
        """Patch MandiDataCollector with a fake returning records per chunk."""
        import data_collector.backfill as bf

        db_path = self.db  # TestCase attribute, captured for the closure

        class FakeClient:
            def fetch_records(self, filt):
                key = (filt.start_date, filt.end_date)
                if key in fail_chunks:
                    raise RuntimeError("transient 502")
                return list(records_by_chunk.get(key, [])), 0

        class FakeStorage:
            """Persists records into the real test DuckDB file (no live APIs)."""

            def __init__(self, db_path):
                self.db_path = db_path
                self.saved = []

            def save_records(self, records, export_parquet=False):
                con = duckdb.connect(self.db_path)
                try:
                    for r in records:
                        # emulate the real storage upsert: same natural key
                        # (date, commodity, state, district, market, source)
                        # replaces the existing row instead of duplicating it
                        con.execute(
                            "DELETE FROM daily_mandi_prices WHERE arrival_date = ? "
                            "AND lower(commodity)=lower(?) AND lower(state)=lower(?) "
                            "AND lower(district)=lower(?) AND lower(market)=lower(?) "
                            "AND lower(source)=lower(?)",
                            [r["arrival_date"], r["commodity"], r["state"],
                             r["district"], r["market"], r["source"]])
                        con.execute(
                            "INSERT INTO daily_mandi_prices VALUES "
                            "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                            [r["arrival_date"], r["commodity"], r["state"],
                             r["district"], r["market"], r["variety"],
                             r["grade"], r["min_price"], r["max_price"],
                             r["modal_price"], r["arrival_quantity"],
                             r["modal_price_type"], r["source"]])
                finally:
                    con.close()
                self.saved.extend(records)
                return len(records)

        class FakeCollector:
            def __init__(self, *a, **k):
                self.ceda_client = FakeClient()
                self.datagov_client = FakeClient()
                self.storage = FakeStorage(db_path)

        self._orig = bf._make_collector
        bf._make_collector = lambda: FakeCollector()
        return bf

    def _unpatch(self, bf):
        bf._make_collector = self._orig


class TestRunBackfillBehavior(_FakeCollectorMixin, unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / "test.duckdb")
        _init_db(self.db).close()

    def tearDown(self):
        self.tmp.cleanup()

    def _rec(self, d):
        return {"arrival_date": date(2021, 1, d), "commodity": "Onion",
                "state": "Maharashtra", "district": "Pune", "market": "Pune Apmc",
                "variety": "Local", "grade": "FAQ", "min_price": 10.0,
                "max_price": 12.0, "modal_price": 11.0, "arrival_quantity": 5.0,
                "modal_price_type": "reported", "source": "ceda"}

    def test_partially_populated_chunk_is_not_skipped(self):
        """3 rows exist for a chunk whose source really has 20 -> re-fetch."""
        bf = self._patch({("2021-01-01", "2021-01-15"): [self._rec(d) for d in range(1, 21)]})
        try:
            con = _init_db(self.db)
            for d in (2, 5, 9):  # partial data already stored
                con.execute(
                    "INSERT INTO daily_mandi_prices VALUES "
                    f"('2021-01-0{d}','Onion','Maharashtra','Pune','Pune Apmc',"
                    "'Local','FAQ',10,12,11,5,'reported','ceda')")
            con.close()
            stats = run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-15", db_path=self.db,
                pacing_seconds=0)
            # the chunk must be re-fetched, not skipped
            self.assertEqual(stats.chunks_skipped, 0)
            self.assertEqual(stats.chunks_done, 1)
            self.assertEqual(stats.records_fetched, 20)
            # existing rows preserved + 17 net new (3 were already there)
            self.assertEqual(stats.records_after - stats.records_before, 17)
            # duplicates metric is an ESTIMATE: fetched - net growth
            self.assertEqual(stats.duplicates_skipped, 3)
        finally:
            self._unpatch(bf)

    def test_district_scope_does_not_inherit_other_completion(self):
        """A chunk completed for Pune must not be skipped for a Nashik backfill."""
        bf = self._patch({})
        try:
            con = duckdb.connect(self.db)
            bf._ensure_chunk_table(con)
            # mark chunk complete for district=Pune only
            bf._mark_chunk_complete(
                con, "ceda", "Onion", "Maharashtra", "Pune", None,
                "2021-01-01", "2021-01-15")
            con.close()
            self.assertTrue(bf._is_chunk_complete(
                duckdb.connect(self.db), "ceda", "Onion", "Maharashtra",
                "Pune", None, "2021-01-01", "2021-01-15"))
            con2 = duckdb.connect(self.db)
            self.assertFalse(bf._is_chunk_complete(
                con2, "ceda", "Onion", "Maharashtra", "Nashik", None,
                "2021-01-01", "2021-01-15"))
            self.assertFalse(bf._is_chunk_complete(
                con2, "ceda", "Onion", "Maharashtra", None, None,
                "2021-01-01", "2021-01-15"))
            con2.close()
        finally:
            self._unpatch(bf)

    def test_completed_chunk_skipped_via_status_record(self):
        """Chunks with a reliable completion record are skipped on re-run."""
        bf = self._patch({})  # fake fetch would return nothing if called
        try:
            con = duckdb.connect(self.db)
            bf._ensure_chunk_table(con)
            bf._mark_chunk_complete(
                con, "ceda", "Onion", "Maharashtra", None, None,
                "2021-01-01", "2021-01-15")
            con.close()
            stats = run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-15", db_path=self.db,
                pacing_seconds=0)
            self.assertEqual(stats.chunks_skipped, 1)
            self.assertEqual(stats.chunks_done, 0)
            self.assertEqual(stats.records_fetched, 0)
        finally:
            self._unpatch(bf)

    def test_repeated_backfill_is_duplicate_safe(self):
        """Running the same backfill twice never duplicates stored rows."""
        bf = self._patch({("2021-01-01", "2021-01-15"): [self._rec(5)]})
        try:
            run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-15", db_path=self.db,
                pacing_seconds=0)
            stats2 = run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-15", db_path=self.db,
                pacing_seconds=0)
            con = duckdb.connect(self.db, read_only=True)
            n = con.execute("SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
            con.close()
            self.assertEqual(n, 1)                 # no duplicates
            self.assertEqual(stats2.chunks_skipped, 1)  # fully resumed
        finally:
            self._unpatch(bf)

    def test_records_saved_and_existing_preserved(self):
        bf = self._patch({("2021-01-01", "2021-01-15"): [self._rec(5)]})
        try:
            con = _init_db(self.db)
            con.execute("INSERT INTO daily_mandi_prices VALUES "
                        "('2021-01-31','Onion','Maharashtra','Pune','Pune Apmc',"
                        "'Local','FAQ',9,11,10,4,'reported','ceda')")
            con.close()
            stats = run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-31", db_path=self.db,
                pacing_seconds=0)
            self.assertEqual((stats.records_fetched, stats.records_saved), (1, 1))
            con = duckdb.connect(self.db, read_only=True)
            n = con.execute("SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
            con.close()
            self.assertEqual(n, 2)  # existing preserved + 1 new
            self.assertEqual((stats.records_before, stats.records_after), (1, 2))
        finally:
            self._unpatch(bf)

    def test_partial_chunk_failure_recorded_not_silent(self):
        bf = self._patch({}, fail_chunks={("2021-01-16", "2021-01-30")})
        try:
            stats = run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-30", db_path=self.db,
                pacing_seconds=0, max_retries_per_chunk=1)
            self.assertEqual(stats.chunks_failed, 1)
            self.assertEqual(stats.chunks_done, 1)
            self.assertEqual(len(stats.failures), 1)
            self.assertEqual(stats.failures[0]["error"], "transient 502")
            self.assertIn("transient 502", stats.summary())
        finally:
            self._unpatch(bf)

    def test_progress_accounting(self):
        bf = self._patch({("2021-01-01", "2021-01-15"): [self._rec(2)]})
        try:
            stats = run_backfill(
                source="ceda", commodity="Onion", state="Maharashtra",
                start_date="2021-01-01", end_date="2021-01-30", db_path=self.db,
                pacing_seconds=0)
            self.assertEqual(stats.chunks_total, 2)
            self.assertEqual(stats.chunks_done, 2)
            self.assertEqual(stats.records_fetched, 1)
            self.assertEqual(stats.duplicates_skipped, 0)
            self.assertEqual(stats.records_after, 1)
        finally:
            self._unpatch(bf)

    def test_invalid_source_rejected(self):
        bf = self._patch({})
        try:
            with self.assertRaises(ValueError):
                run_backfill(source="enam", commodity="Onion", state="X",
                             start_date="2021-01-01", end_date="2021-01-02",
                             db_path=self.db, pacing_seconds=0)
        finally:
            self._unpatch(bf)

