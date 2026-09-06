"""Deterministic tests for ForecastService freshness / staleness metadata.

Synthetic DuckDB only -- no live APIs, no real Parquet, no real artifacts.
Covers: current model, stale model, stale DPI, metadata exposure, missing
latest data, and refusal to silently combine sources.
"""

import os
import sys
import tempfile
import unittest

import duckdb
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.dataset import GapConfig, SeriesConfig, build_dataset  # noqa: E402
from forecasting.demand_pressure import build_demand_pressure  # noqa: E402
from forecasting.features import add_features  # noqa: E402
from forecasting.model_gbt import GBTConfig, save_model, train_gbt  # noqa: E402
from forecasting.service import (  # noqa: E402
    ForecastService, SeriesIdentifier, SeriesMismatchError)

LABEL = "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"
IDENT = SeriesIdentifier(commodity="Onion", state="Maharashtra",
                         district="Pune", market="Pune(Pimpri)")
AGMARKNET_END = pd.Timestamp("2025-10-30")
DATA_GOV_END = pd.Timestamp("2026-08-29")   # mirrors the production gap
N_HISTORY = 150


def _write_db(path, agmarknet_end=AGMARKNET_END, datagov_end=None,
              arrivals_end=None, overlap=False, datagov_market="Pune(Pimpri)"):
    """Creates a minimal canonical daily_mandi_prices table."""
    con = duckdb.connect(path)
    con.execute("""
        CREATE TABLE daily_mandi_prices (
            arrival_date DATE, commodity VARCHAR, state VARCHAR,
            district VARCHAR, market VARCHAR, variety VARCHAR, grade VARCHAR,
            min_price DOUBLE, modal_price DOUBLE, max_price DOUBLE,
            arrival_quantity DOUBLE, price_unit VARCHAR,
            quantity_unit VARCHAR, modal_price_type VARCHAR, source VARCHAR)
    """)
    start = agmarknet_end - pd.Timedelta(days=N_HISTORY - 1)
    dates = pd.date_range(start, agmarknet_end, freq="D")
    n = len(dates)
    prices = 1000 + 50 * np.sin(2 * np.pi * np.arange(n) / 30)
    arrivals_end = arrivals_end or agmarknet_end
    rows = []
    for i, d in enumerate(dates):
        has_arr = d <= arrivals_end
        rows.append((d.date(), "Onion", "Maharashtra", "Pune", "Pune(Pimpri)",
                     "Other", "FAQ", float(prices[i] - 20), float(prices[i]),
                     float(prices[i] + 20),
                     10.0 + i % 5 if has_arr else None,
                     "Rs/Quintal", "Tonnes", "reported", "agmarknet-direct"))
    if overlap:
        rows.append((agmarknet_end.date(), "Onion", "Maharashtra", "Pune",
                     "Pune(Pimpri)", "Other", "FAQ", 900.0, 950.0, 1000.0,
                     None, "Rs/Quintal", "Tonnes", "reported", "data.gov.in"))
    if datagov_end is not None:
        for j, d in enumerate(pd.date_range(agmarknet_end + pd.Timedelta(days=1),
                                            datagov_end, freq="D")):
            p = 1200.0 + j
            rows.append((d.date(), "Onion", "Maharashtra", "Pune",
                         datagov_market, "Other", "FAQ", p - 20, p, p + 20,
                         8.0, "Rs/Quintal", "Tonnes", "reported",
                         "data.gov.in"))
    con.executemany("INSERT INTO daily_mandi_prices VALUES "
                    "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
    con.close()


def _clean_db(out_dir):
    """A dedicated clean DB (full range, fresh arrivals, no data.gov.in) so
    artifacts train on a stable, full series regardless of the test scenario."""
    path = os.path.join(out_dir, "_clean.duckdb")
    _write_db(path)
    return path


def _add_series(path):
    """Appends a second (Onion/Gujarat/Rajkot) series to the DB so a
    cross-series forecast request has observations to build a dataset from."""
    con = duckdb.connect(path)
    rows = []
    prices = [1300.0 + i for i in range(N_HISTORY)]
    for i, d in enumerate(pd.date_range(
            AGMARKNET_END - pd.Timedelta(days=N_HISTORY - 1), AGMARKNET_END, freq="D")):
        rows.append((d.date(), "Onion", "Gujarat", "Rajkot", "Rajkot",
                     "Other", "FAQ", prices[i] - 20, prices[i], prices[i] + 20,
                     5.0, "Rs/Quintal", "Tonnes", "reported",
                     "agmarknet-direct"))
    con.executemany("INSERT INTO daily_mandi_prices VALUES "
                    "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
    con.close()


def _train_artifacts(db_path, out_dir, dpi=False):
    """Trains tiny deterministic artifacts on a CLEAN (full-arrival) series.

    Artifacts are trained on their own clean DB so feature columns always match
    the service's inference pipeline, independent of the scenario being tested
    (e.g. a stale-arrival DB must not interfere with DPI training)."""
    clean = _clean_db(out_dir)
    paths = {}
    base = build_dataset(
        SeriesConfig(key=IDENT.key(), target="modal_price", source="agmarknet-direct"),
        db_path=clean, gap_cfg=GapConfig())
    feats = add_features(base, horizons=[1], include_arrivals=True)
    artifact, _ = train_gbt(feats, horizon=1, series_label=LABEL,
                            config=GBTConfig(n_estimators=10, seed=42))
    p = os.path.join(out_dir, "_price_h1.joblib")
    save_model(artifact, p)
    paths[1] = p
    if dpi:
        dpi_frame = build_demand_pressure(base)
        dfeats = add_features(dpi_frame, horizons=[1],
                              include_arrivals=False)
        dartifact, _ = train_gbt(dfeats, horizon=1, series_label=LABEL + "|DPI",
                                 config=GBTConfig(n_estimators=10, seed=42))
        dp = os.path.join(out_dir, "_dpi_h1.joblib")
        save_model(dartifact, dp)
        paths["dpi"] = dp
    return paths


def _service(db_path, paths, **kw):
    return ForecastService(db_path=db_path, price_model_fmt=paths[1],
                           dpi_model_fmt=paths.get("dpi", paths[1]),model_source="agmarknet-direct", **kw)


class TestFreshness(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        self.db = os.path.join(self.dir, "t.duckdb")

    def tearDown(self):
        self.tmp.cleanup()

    def test_current_model_when_single_source(self):
        _write_db(self.db)
        paths = _train_artifacts(self.db, self.dir)
        out = _service(self.db, paths).price_forecast(IDENT, horizons=(1,))
        f = out.freshness
        self.assertTrue(f.forecast_is_current)
        self.assertEqual(f.inference_state, "current")
        self.assertEqual(f.staleness_days, 0)
        self.assertEqual(f.model_as_of_date, str(AGMARKNET_END.date()))
        self.assertEqual(f.latest_available_market_data_date,
                         str(AGMARKNET_END.date()))
        self.assertEqual(f.source_used_for_model, "agmarknet-direct")
        self.assertEqual(f.warnings, [])

    def test_stale_model_flagged_not_hidden(self):
        _write_db(self.db, datagov_end=DATA_GOV_END)
        paths = _train_artifacts(self.db, self.dir)
        out = _service(self.db, paths).price_forecast(IDENT, horizons=(1,))
        f = out.freshness
        self.assertFalse(f.forecast_is_current)
        self.assertEqual(f.inference_state, "stale")
        self.assertEqual(f.model_as_of_date, str(AGMARKNET_END.date()))
        self.assertEqual(f.latest_available_market_data_date,
                         str(DATA_GOV_END.date()))
        self.assertEqual(f.source_used_for_latest_observation, "data.gov.in")
        self.assertGreater(f.staleness_days, 100)
        self.assertTrue(f.warnings)
        self.assertEqual(len(out.warnings), len(f.warnings))
        self.assertTrue(any("NOT merged" in w for w in out.warnings))
        self.assertTrue(out.price_forecasts)   # still served, but flagged

    def test_model_dataset_ignores_other_source_rows(self):
        _write_db(self.db, datagov_end=DATA_GOV_END)
        paths = _train_artifacts(self.db, self.dir)
        base = _service(self.db, paths)._dataset(IDENT)
        self.assertLessEqual(pd.Timestamp(base["date"].max()),
                             AGMARKNET_END + pd.Timedelta(days=1))

    def test_stale_dpi_when_arrivals_older_than_prices(self):
        arr_end = AGMARKNET_END - pd.Timedelta(days=30)
        _write_db(self.db, arrivals_end=arr_end)
        paths = _train_artifacts(self.db, self.dir, dpi=True)
        out = _service(self.db, paths).full_outlook(IDENT, horizons=(1,))
        dpi = out.demand_pressure
        self.assertIsNotNone(dpi)
        self.assertFalse(dpi.dpi_is_current)
        self.assertGreaterEqual(dpi.dpi_staleness_days, 30)
        self.assertEqual(dpi.latest_arrival_date, str(arr_end.date()))
        self.assertTrue(any("DPI is stale" in w for w in out.warnings))

    def test_dpi_current_when_arrivals_fresh(self):
        _write_db(self.db)
        paths = _train_artifacts(self.db, self.dir, dpi=True)
        out = _service(self.db, paths).full_outlook(IDENT, horizons=(1,))
        self.assertTrue(out.demand_pressure.dpi_is_current)
        self.assertEqual(out.demand_pressure.dpi_staleness_days, 0)

    def test_missing_series_raises(self):
        _write_db(self.db)
        paths = _train_artifacts(self.db, self.dir)
        empty = SeriesIdentifier(commodity="Garlic", state="Punjab",
                                 district="Amritsar", market="Amritsar")
        with self.assertRaises(ValueError):
            _service(self.db, paths).price_forecast(empty, horizons=(1,))

    def test_missing_model_source_raises(self):
        _write_db(self.db, datagov_end=DATA_GOV_END)
        con = duckdb.connect(self.db)
        con.execute(
    "DELETE FROM daily_mandi_prices WHERE LOWER(source) = 'agmarknet-direct'"
)
        con.close()
        paths = _train_artifacts(self.db, self.dir)
        with self.assertRaises(ValueError) as ctx:
            _service(self.db, paths).price_forecast(IDENT, horizons=(1,))
        self.assertIn("model source", str(ctx.exception))

    def test_refuses_to_silently_combine_sources(self):
        _write_db(self.db, datagov_end=DATA_GOV_END, overlap=True)
        with self.assertRaises(ValueError) as ctx:
            build_dataset(SeriesConfig(key=IDENT.key(), target="modal_price",
                                       source=None),
                          db_path=self.db, gap_cfg=GapConfig())
        self.assertIn("silently", str(ctx.exception))

    def test_series_mismatch_rejected(self):
        _write_db(self.db)
        _add_series(self.db)   # Onion/Gujarat/Rajkot so the request builds
        paths = _train_artifacts(self.db, self.dir)
        other = SeriesIdentifier(commodity="Onion", state="Gujarat",
                                 district="Rajkot", market="Rajkot")
        with self.assertRaises(SeriesMismatchError):
            _service(self.db, paths).price_forecast(other, horizons=(1,))

    def test_staleness_threshold_configurable(self):
        _write_db(self.db, datagov_end=DATA_GOV_END)
        paths = _train_artifacts(self.db, self.dir)
        out = _service(self.db, paths,
                       max_staleness_days=100000).price_forecast(
            IDENT, horizons=(1,))
        self.assertTrue(out.freshness.forecast_is_current)
        self.assertEqual(out.warnings, [])

    def test_stale_detected_via_normalized_market_spelling(self):
        # Data.gov.in reports the SAME physical market under a different
        # spelling ("Pune(Pimpri) Apmc"); freshness must still surface it.
        _write_db(self.db, datagov_end=DATA_GOV_END,
                  datagov_market="Pune Pimpri Apmc")
        paths = _train_artifacts(self.db, self.dir)
        out = _service(self.db, paths).price_forecast(IDENT, horizons=(1,))
        f = out.freshness
        self.assertFalse(f.forecast_is_current)
        self.assertEqual(f.source_used_for_latest_observation, "data.gov.in")
        self.assertEqual(f.latest_available_market_data_date,
                         str(DATA_GOV_END.date()))
        self.assertGreater(f.staleness_days, 100)
        self.assertTrue(any("matched for stale" in w for w in out.warnings)
                        or any("NOT merged" in w for w in out.warnings))

    def test_exact_and_normalized_markets_both_present(self):
        # When the DB has both the exact model market and a normalized-equal
        # foreign-spelling market, freshness reports the newest across them.
        _write_db(self.db, datagov_end=DATA_GOV_END)
        con = duckdb.connect(self.db)
        rows = []
        for i, d in enumerate(pd.date_range(DATA_GOV_END + pd.Timedelta(days=1),
                                            DATA_GOV_END + pd.Timedelta(days=3),
                                            freq="D")):
            rows.append((d.date(), "Onion", "Maharashtra", "Pune",
                        "Pune(Pimpri) Apmc", "Other", "FAQ",
                        1400.0 + i, 1450.0 + i, 1500.0 + i, 9.0,
                        "Rs/Quintal", "Tonnes", "reported", "data.gov.in"))
        con.executemany("INSERT INTO daily_mandi_prices VALUES "
                        "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
        con.close()
        paths = _train_artifacts(self.db, self.dir)
        out = _service(self.db, paths).price_forecast(IDENT, horizons=(1,))
        f = out.freshness
        expect = str((DATA_GOV_END + pd.Timedelta(days=3)).date())
        self.assertFalse(f.forecast_is_current)
        self.assertEqual(f.latest_available_market_data_date, expect)
        self.assertGreater(f.staleness_days, 103)
        # still a single model source in the inference dataset
        self.assertEqual(f.source_used_for_model, "agmarknet-direct")


if __name__ == "__main__":
    unittest.main()


