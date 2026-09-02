"""
Source-integrity tests: field handling, arrival-quantity provenance, join
behavior and source separation between the Data.gov.in and CEDA/Agmarknet
clients. All HTTP is mocked -- no live government API calls.

Verified-against-real-responses fixtures (probed 2026-08-29 live unless noted):
  - CEDA /prices:        {t, cmdty, market_id, market_name, state_id,
                          state_name, district_id, district_name, variety,
                          p_min, p_modal, p_max}  (no `grade`, no `qty`)
  - CEDA /quantities:    {t, cmdty, state_id, state, market_id, market_name,
                          state_name, district_id, district_name, qty}
                          (no `variety`, no `grade`, no unit field)
  - Data.gov.in price:   Capitalized OGD keys (Arrival_Date, State, District,
                          Market, Commodity, Variety, Grade, Min_Price,
                          Modal_Price, Max_Price); the parser also accepts the
                          lowercase variants. Our own 17,589 data.gov.in
                          records carry zero arrival quantities -- the field is
                          absent from the source resource as queried (see
                          readme.md for the complete investigation).
"""
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import pandas as pd

from backend.demand_forecasting.data_collector.cli import format_query_table
from backend.demand_forecasting.data_collector.client_ceda import CedaAgmarknetClient
from backend.demand_forecasting.data_collector.client_datagov import DataGovClient
from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.models import CollectionFilter, MandiRecord
from backend.demand_forecasting.data_collector.storage import StorageEngine
from backend.demand_forecasting.data_collector.validator import MandiDataValidator


def fast_config(**overrides):
    base = dict(
        DATA_GOV_API_KEY="test-api-key",
        MAX_RETRIES=2,
        INITIAL_RETRY_DELAY=0.0,
        MAX_RETRY_DELAY=60.0,
        REQUEST_PACING_DELAY=0.0,
    )
    base.update(overrides)
    return Config(**base)


# ---------------------------------------------------------------------------
# Real CEDA response shapes (verified 2026-08-29 via live probes)
# ---------------------------------------------------------------------------

CEDA_PRICE_ROW = {
    "t": "2025-10-30",
    "cmdty": "Onion",
    "market_id": 1464,
    "market_name": "Vai",
    "state_id": 27,
    "state_name": "Maharashtra",
    "district_id": 527,
    "district_name": "Satara",
    "variety": "Local",
    "p_min": 1000,
    "p_max": 2000,
    "p_modal": 1500,
}

CEDA_QTY_ROW = {
    "t": "2025-10-30",
    "cmdty": "Onion",
    "state_id": 27,
    "state": "Maharashtra",
    "market_id": 1464,
    "market_name": "Vai",
    "state_name": "Maharashtra",
    "district_id": 527,
    "district_name": "Satara",
    "qty": 207.2,
}

# Data.gov.in price row shape (Documented OGD keys; lowercase also accepted).
DATAGOV_PRICE_ROW = {
    "Arrival_Date": "27/08/2026",
    "State": "Maharashtra",
    "District": "Nashik",
    "Market": "Lasalgaon APMC",
    "Commodity": "Onion",
    "Variety": "Red",
    "Grade": "FAQ",
    "Min_Price": "1000",
    "Modal_Price": "1200",
    "Max_Price": "1400",
}

# ===========================================================================
# Test classes begin here. The file is intentionally class-ordered:
#   Data.gov.in parsing -> CEDA price/quantity join -> storage source
#   separation -> CLI filtering/display -> coverage diagnostics.
# ===========================================================================
class TestDataGovPriceResponse(unittest.TestCase):
    """End-to-end Data.gov.in parsing from a mocked paginated response."""

    def setUp(self):
        self.client = DataGovClient(fast_config())

    def test_capitalized_ogd_price_row_parses(self):
        payload = {"total": 1, "records": [dict(DATAGOV_PRICE_ROW)]}
        with patch.object(self.client, "_execute_request", return_value=payload):
            records, anomalies = self.client._fetch_single_query("res", {})
        self.assertEqual(len(records), 1)
        rec = records[0]
        self.assertEqual(rec.arrival_date, "2026-08-27")
        self.assertEqual(rec.commodity, "Onion")
        self.assertEqual(rec.state, "Maharashtra")
        self.assertEqual(rec.market, "Lasalgaon")  # canonicalized (APMC stripped)
        self.assertEqual(rec.raw_market, "Lasalgaon APMC")  # verbatim provenance
        self.assertEqual(rec.variety, "Red")
        self.assertEqual(rec.grade, "FAQ")
        self.assertEqual(rec.min_price, 1000.0)
        self.assertEqual(rec.modal_price, 1200.0)
        self.assertEqual(rec.max_price, 1400.0)
        self.assertEqual(rec.modal_price_type, "reported")
        # Raw provenance spellings preserved verbatim
        self.assertEqual(rec.raw_state, "Maharashtra")
        self.assertEqual(rec.raw_commodity, "Onion")
        self.assertEqual(rec.raw_variety, "Red")
        self.assertEqual(rec.source, "data.gov.in")

    def test_lowercase_price_row_parses(self):
        raw = {
            "arrival_date": "2026-08-27",
            "state": "Maharashtra",
            "district": "Nashik",
            "market": "Lasalgaon Apmc",
            "commodity": "Onion",
            "variety": "Red",
            "grade": "FAQ",
            "min_price": "1000",
            "modal_price": "1200",
            "max_price": "1400",
        }
        rec, is_anomaly = MandiDataValidator.validate_and_clean_record(raw, source="data.gov.in")
        self.assertIsNotNone(rec)
        self.assertFalse(is_anomaly)
        self.assertEqual(rec.modal_price, 1200.0)

    def test_datagov_response_with_arrival_quantity(self):
        """If a Data.gov.in resource ever carries an arrival field (Arrivals /
        arrival_quantity), the parser captures it without inventing anything."""
        raw = dict(DATAGOV_PRICE_ROW)
        raw["Arrivals"] = "150.5"
        rec, _ = MandiDataValidator.validate_and_clean_record(raw, source="data.gov.in")
        self.assertEqual(rec.arrival_quantity, 150.5)
        self.assertEqual(rec.quantity_unit, "Tonnes")

    def test_datagov_missing_arrival_quantity_stays_none(self):
        """Price-only rows must NOT fabricate a quantity or a unit."""
        rec, _ = MandiDataValidator.validate_and_clean_record(
            dict(DATAGOV_PRICE_ROW), source="data.gov.in"
        )
        self.assertIsNone(rec.arrival_quantity)
        self.assertIsNone(rec.quantity_unit)
class TestCedaPriceQuantityJoin(unittest.TestCase):
    """CEDA has separate /prices and /quantities endpoints; the client joins
    them on (date, state, district, market, commodity) -- verified real shape."""

    def setUp(self):
        self.client = CedaAgmarknetClient(fast_config())
        self.client.find_state_id = lambda _name: 20
        self.client.find_commodity_id = lambda _name: 23

    def _fetch(self, price_rows, qty_rows):
        def side_effect(endpoint, payload):
            if endpoint == "prices":
                return [dict(r) for r in price_rows]
            if endpoint == "quantities":
                return [dict(r) for r in qty_rows]
            return []

        f = CollectionFilter(
            commodity="Onion", state="Maharashtra",
            start_date="2025-10-30", end_date="2025-10-30",
        )
        # Fresh copies per call: the CEDA client attaches matched quantities by
        # mutating `p_raw["arrival_quantity"]`, which would otherwise leak into
        # the next test via the module-level fixtures.
        with patch.object(self.client, "_post_with_retry", side_effect=side_effect):
            return self.client.fetch_records(f)

    def test_matched_quantity_attaches_to_price_record(self):
        records, anomalies = self._fetch([CEDA_PRICE_ROW], [CEDA_QTY_ROW])
        self.assertEqual(len(records), 1)
        rec = records[0]
        self.assertEqual(rec.arrival_quantity, 207.2)
        self.assertEqual(rec.quantity_unit, "Tonnes")
        self.assertEqual(rec.min_price, 1000.0)
        self.assertEqual(rec.modal_price, 1500.0)
        self.assertEqual(rec.max_price, 2000.0)
        self.assertEqual(rec.variety, "Local")
        self.assertEqual(rec.source, "Agmarknet-CEDA")

    def test_price_without_quantity_leaves_qty_none(self):
        records, _ = self._fetch([CEDA_PRICE_ROW], [])
        self.assertEqual(len(records), 1)
        self.assertIsNone(records[0].arrival_quantity)
        self.assertIsNone(records[0].quantity_unit)

    def test_unmatched_arrival_record_is_kept(self):
        """A quantity row with no matching price row still yields a
        quantity-only record (prices stay None) -- arrivals are not dropped."""
        orphan_qty = dict(CEDA_QTY_ROW)
        orphan_qty["market_id"] = 9999  # distinct market -> genuine orphan
        orphan_qty["market_name"] = "Sangli(Phale, Bhajipura Market)"
        # One quantity matches the Vai price row; one is an orphan.
        records, _ = self._fetch([CEDA_PRICE_ROW], [CEDA_QTY_ROW, orphan_qty])
        matched = [r for r in records if r.market == "Vai" and r.arrival_quantity == 207.2]
        unmatched = [r for r in records if "Sangli" in r.market]
        self.assertEqual(len(records), 2)
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0].modal_price, 1500.0)
        self.assertEqual(len(unmatched), 1)
        self.assertEqual(unmatched[0].arrival_quantity, 207.2)
        self.assertIsNone(unmatched[0].modal_price)

    def test_join_is_variety_and_grade_agnostic(self):
        """
        CEDA /quantities has no variety/grade (verified), so the join operates
        at (date, state, district, market, commodity) granularity. A quantity
        is attached to the first matching price row; the variety/grade
        provenance always comes from the price side, and grade defaults to
        'FAQ' because CEDA prices do not report grade.
        """
        price_local = dict(CEDA_PRICE_ROW, variety="Local")
        price_red = dict(CEDA_PRICE_ROW, variety="Red")
        records, _ = self._fetch([price_local, price_red], [CEDA_QTY_ROW])
        qty_records = [r for r in records if r.arrival_quantity is not None]
        self.assertEqual(len(qty_records), 1)
        self.assertEqual(qty_records[0].variety, "Local")  # first price row
        self.assertEqual(qty_records[0].grade, "FAQ")  # CEDA prices carry no grade

    def test_grade_distinct_price_rows_have_distinct_keys(self):
        """Grade-distinct rows from the same CEDA price response must not
        overwrite each other in storage (PK includes grade)."""
        rec_a, _ = MandiDataValidator.validate_and_clean_record(
            dict(CEDA_PRICE_ROW, variety="Local"), source="Agmarknet-CEDA"
        )
        rec_b, _ = MandiDataValidator.validate_and_clean_record(
            dict(CEDA_PRICE_ROW, variety="Other"), source="Agmarknet-CEDA"
        )
        self.assertNotEqual(rec_a.composite_key, rec_b.composite_key)
class TestStorageSourceSeparation(unittest.TestCase):
    """Same identity from two sources: both rows kept, source filter works."""

    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.storage = StorageEngine(
            Config(
                DUCKDB_PATH=Path(self._tmp.name) / "test.duckdb",
                PARQUET_DIR=Path(self._tmp.name) / "parquet",
                DATA_DIR=Path(self._tmp.name),
            )
        )

    def tearDown(self):
        self._tmp.cleanup()

    def _record(self, source):
        return MandiRecord(
            arrival_date="2026-08-27",
            state="Maharashtra", district="Nashik", market="Lasalgaon",
            commodity="Onion", variety="Red", grade="FAQ",
            min_price=1000.0, modal_price=1200.0, max_price=1400.0,
            arrival_quantity=207.2, quantity_unit="Tonnes", source=source,
        )

    def test_same_identity_different_sources_are_separate_rows(self):
        self.storage.save_records(
            [self._record("Agmarknet-CEDA"), self._record("data.gov.in")],
            export_parquet=False,
        )
        self.assertEqual(self.storage.get_summary_stats()["total_records"], 2)

        df = self.storage.query_prices(source="ceda")
        self.assertEqual(len(df), 1)
        self.assertEqual(df.iloc[0]["source"], "Agmarknet-CEDA")

        df = self.storage.query_prices(source="datagov")
        self.assertEqual(len(df), 1)
        self.assertEqual(df.iloc[0]["source"], "data.gov.in")

    def test_duplicate_records_same_source_dedupe(self):
        self.storage.save_records([self._record("data.gov.in")], export_parquet=False)
        self.storage.save_records([self._record("data.gov.in")], export_parquet=False)
        self.assertEqual(self.storage.get_summary_stats()["total_records"], 1)
class TestQueryCliFiltering(unittest.TestCase):
    """CLI query filtering by crop/state/district/market/date (data-access layer)."""

    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.storage = StorageEngine(
            Config(
                DUCKDB_PATH=Path(self._tmp.name) / "test.duckdb",
                PARQUET_DIR=Path(self._tmp.name) / "parquet",
                DATA_DIR=Path(self._tmp.name),
            )
        )
        self.storage.save_records(
            [
                MandiRecord(
                    arrival_date="2026-08-27", state="Maharashtra",
                    district="Nashik", market="Lasalgaon",
                    commodity="Onion", variety="Red", grade="FAQ",
                    min_price=1000.0, modal_price=1200.0, max_price=1400.0,
                    arrival_quantity=250.0, quantity_unit="Tonnes",
                    source="data.gov.in",
                ),
                MandiRecord(
                    arrival_date="2026-08-26", state="Punjab",
                    district="Ludhiana", market="Ludhiana",
                    commodity="Wheat", variety="Dara", grade="FAQ",
                    min_price=2275.0, modal_price=2300.0, max_price=2350.0,
                    arrival_quantity=120.0, quantity_unit="Tonnes",
                    source="Agmarknet-CEDA",
                ),
                MandiRecord(
                    arrival_date="2026-08-28", state="Maharashtra",
                    district="Nashik", market="Nashik",
                    commodity="Onion", variety="Red", grade="Local",
                    min_price=3000.0, modal_price=3200.0, max_price=3400.0,
                    source="data.gov.in",
                ),
            ],
            export_parquet=False,
        )

    def tearDown(self):
        self._tmp.cleanup()

    def test_filter_by_every_column(self):
        df = self.storage.query_prices(
            commodity="onion",        # case-insensitive substring
            state="maharashtra",
            district="nashik",
            market="lasalgaon",
            variety="red",
            grade="faq",
            source="datagov",
        )
        self.assertEqual(len(df), 1)
        self.assertEqual(df.iloc[0]["market"], "Lasalgaon")

    def test_filter_by_date_range(self):
        df = self.storage.query_prices(start_date="2026-08-27", end_date="2026-08-28")
        self.assertEqual(len(df), 2)
        self.assertEqual(
            set(df["arrival_date"].dt.date),
            {date(2026, 8, 27), date(2026, 8, 28)},
        )

    def test_grade_filter_separates_rows(self):
        faq = self.storage.query_prices(commodity="Onion", grade="FAQ")
        local = self.storage.query_prices(commodity="Onion", grade="Local")
        self.assertEqual(len(faq), 1)
        self.assertEqual(len(local), 1)

    def test_query_display_shows_quantity_and_unit(self):
        """The CLI table must visibly include arrival_quantity and
        quantity_unit (absent for records without a quantity)."""
        df = self.storage.query_prices(source="ceda", limit=10)
        table = format_query_table(df)
        self.assertIn("arrival_quantity", table)
        self.assertIn("quantity_unit", table)
        self.assertIn("120.0", table)
        self.assertIn("Tonnes", table)

        df_no_qty = self.storage.query_prices(commodity="Onion", grade="Local")
        rec = df_no_qty.iloc[0]
        self.assertTrue(pd.isna(rec["arrival_quantity"]))
        self.assertTrue(pd.isna(rec["quantity_unit"]))
class TestCoverageStats(unittest.TestCase):
    """Data-coverage diagnostics per (commodity, state, district, market)."""

    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.storage = StorageEngine(
            Config(
                DUCKDB_PATH=Path(self._tmp.name) / "test.duckdb",
                PARQUET_DIR=Path(self._tmp.name) / "parquet",
                DATA_DIR=Path(self._tmp.name),
            )
        )
        # Lasalgaon Onion: 3 days, 2 varieties, 1 variant without a quantity
        self.storage.save_records(
            [
                MandiRecord(
                    arrival_date=d, state="Maharashtra", district="Nashik",
                    market="Lasalgaon", commodity="Onion", variety="Red", grade="FAQ",
                    min_price=1000.0, modal_price=1200.0, max_price=1400.0,
                    arrival_quantity=250.0, quantity_unit="Tonnes",
                    source="Agmarknet-CEDA",
                )
                for d in ("2026-08-26", "2026-08-27", "2026-08-28")
            ]
            + [
                MandiRecord(
                    arrival_date="2026-08-27", state="Maharashtra", district="Nashik",
                    market="Lasalgaon", commodity="Onion", variety="White", grade="FAQ",
                    min_price=1100.0, modal_price=1250.0, max_price=1500.0,
                    source="data.gov.in",  # no quantity
                )
            ],
            export_parquet=False,
        )

    def tearDown(self):
        self._tmp.cleanup()

    def test_coverage_stats_content(self):
        df = self.storage.get_coverage_stats(commodity="onion")
        self.assertEqual(len(df), 1)
        row = df.iloc[0]
        self.assertEqual(str(row["first_date"]), "2026-08-26")
        self.assertEqual(str(row["last_date"]), "2026-08-28")
        self.assertEqual(row["span_days"], 3)
        self.assertEqual(row["obs_days"], 3)
        self.assertEqual(row["days_missing"], 0)
        self.assertEqual(row["pct_days_with_data"], 100.0)
        self.assertEqual(row["n_obs"], 4)
        self.assertEqual(row["n_varieties"], 2)
        self.assertEqual(row["n_grades"], 1)
        self.assertEqual(row["obs_with_qty"], 3)
        self.assertEqual(row["pct_with_qty"], 75.0)
        # 4 records, all source-reported modal prices
        self.assertEqual(row["modal_reported"], 4)
        self.assertEqual(row["modal_missing"], 0)
        self.assertEqual(row["modal_imputed"], 0)
        sources = set(row["sources"].split(","))
        self.assertEqual(sources, {"Agmarknet-CEDA", "data.gov.in"})

    def test_coverage_source_and_market_filters(self):
        df = self.storage.get_coverage_stats(
            commodity="onion", market="lasalgaon", source="ceda"
        )
        self.assertEqual(len(df), 1)
        self.assertEqual(int(df.iloc[0]["obs_days"]), 3)


if __name__ == "__main__":
    unittest.main()
