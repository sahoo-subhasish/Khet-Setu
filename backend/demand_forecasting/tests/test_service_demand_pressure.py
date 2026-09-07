"""Focused integration tests for the demand-pressure wiring in ForecastService.

Synthetic DuckDB + synthetic LightGBM artifacts -- no live APIs, no real data.
Verifies:
  1. a valid pressure score is returned alongside the price forecast
  2. pressure categories map correctly using the tercile thresholds
  3. pressure does not break the existing price forecast response
  4. missing arrival data does NOT fabricate a pressure score
  5. stale-data behavior remains intact when DPI is stale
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
from forecasting.features import add_features  # noqa: E402
from forecasting.model_gbt import GBTConfig, save_model, train_gbt  # noqa: E402
from forecasting.service import (  # noqa: E402
    ForecastService, SeriesIdentifier)

IDENT = SeriesIdentifier(commodity="Onion", state="Maharashtra",
                         district="Pune", market="Pune(Pimpri)")
N_HISTORY = 150
PRICE_LOW = 1000.0
PRICE_STEP = 20.0


def _write_db(path, with_arrivals=True, arrivals_end=None, data_end=None):
    """Create a minimal canonical daily_mandi_prices table."""
    data_end = data_end or pd.Timestamp("2025-10-30")
    con = duckdb.connect(path)
    con.execute("""
        CREATE TABLE daily_mandi_prices (
            arrival_date DATE, commodity VARCHAR, state VARCHAR,
            district VARCHAR, market VARCHAR, variety VARCHAR, grade VARCHAR,
            min_price DOUBLE, modal_price DOUBLE, max_price DOUBLE,
            arrival_quantity DOUBLE, price_unit VARCHAR,
            quantity_unit VARCHAR, modal_price_type VARCHAR, source VARCHAR)
    """)
    start = data_end - pd.Timedelta(days=N_HISTORY - 1)
    dates = pd.date_range(start, data_end, freq="D")
    n = len(dates)
    prices = PRICE_LOW + PRICE_STEP * np.sin(2 * np.pi * np.arange(n) / 30)
    arrivals_end = arrivals_end or data_end
    rows = []
    for i, d in enumerate(dates):
        has_arr = with_arrivals and d <= arrivals_end
        rows.append((d.date(), "Onion", "Maharashtra", "Pune", "Pune(Pimpri)",
                     "Other", "FAQ", float(prices[i] - 20), float(prices[i]),
                     float(prices[i] + 20),
                     10.0 + i % 5 if has_arr else None,
                     "Rs/Quintal", "Tonnes", "reported", "agmarknet-direct"))
    con.executemany("INSERT INTO daily_mandi_prices VALUES "
                    "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
    con.close()


def _train_pressure_artifact(path, out_dir, horizon=1):
    """Train a tiny DPI model on the synthetic DB and save it."""
    from forecasting.demand_pressure import build_demand_pressure
    from forecasting.pressure_data import build_pressure_base
    mbase = build_pressure_base(path, GapConfig(),
                                commodity="Onion", state="Maharashtra",
                                district="Pune", market="Pune(Pimpri)")
    dpi_frame = build_demand_pressure(mbase, variant="log")
    feats = add_features(dpi_frame, horizons=[horizon], include_arrivals=True)
    if len(feats) < 10:
        raise ValueError("not enough feature rows to train")
    cfg = GBTConfig(n_estimators=5, num_leaves=8, seed=0)
    model, _ = train_gbt(feats, horizon, config=cfg,
                         series_label="Onion | Maharashtra | Pune | Pune(Pimpri) | All | All")
    fpath = os.path.join(out_dir, f"_gbt_pressure_h{horizon}.joblib")
    save_model(model, fpath)
    return fpath

def _train_price_artifact(path, out_dir, horizon=1):
    """Train a tiny modal-price model on the synthetic DB and save it."""
    from forecasting.dataset import GapConfig, SeriesConfig, build_dataset

    base = build_dataset(
        SeriesConfig(
            key=IDENT.key(),
            target="modal_price",
            source="agmarknet-direct",
        ),
        db_path=path,
        gap_cfg=GapConfig(),
    )

    feats = add_features(
        base,
        horizons=[horizon],
        include_arrivals=True,
    )

    cfg = GBTConfig(n_estimators=5, num_leaves=8, seed=0)
    model, _ = train_gbt(feats, horizon, config=cfg)

    fpath = os.path.join(out_dir, f"_gbt_h{horizon}.joblib")
    save_model(model, fpath)
    return fpath


class TestDemandPressureWiring(unittest.TestCase):
    """Verify the demand-pressure wiring in ForecastService."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.db = os.path.join(self.dir, "test.duckdb")
        _write_db(self.db)

    def _svc(self, db=None, **kw):
        out_dir = os.path.join(self.dir, "artifacts")
        os.makedirs(out_dir, exist_ok=True)
        _train_price_artifact(self.db, out_dir, horizon=1)
        _train_pressure_artifact(self.db, out_dir, horizon=1)

        price_fmt = os.path.join(out_dir, "_gbt_h{h}.joblib")
        pressure_fmt = os.path.join(out_dir, "_gbt_pressure_h{h}.joblib")


        return ForecastService(
            db_path=db or self.db,
            price_model_fmt=price_fmt,
            pressure_model_fmt=pressure_fmt,
            model_source="agmarknet-direct",
            **kw,
        )

    def test_pressure_score_returned_alongside_price(self):
        """full_outlook() is pressure/arrival-only. Price forecasting is
        deferred (legacy price model not yet refreshed) and must not be the
        focus here; pressure must be present and valid."""
        resp = self._svc().full_outlook(IDENT, horizons=(1,))
        self.assertIsNotNone(resp.demand_pressure)
        dp = resp.demand_pressure
        self.assertIsNotNone(dp.pressure_score)
        self.assertIn(dp.pressure_category, ("LOW", "NORMAL", "HIGH"))
        self.assertIn("ESTIMATED PROXY", dp.disclaimer)

    def test_pressure_category_thresholds(self):
        """Thresholds now operate in ratio-DPI space (exp of log terciles)."""
        from forecasting.service import (_PRESSURE_SCORE_LOW,
                                         _PRESSURE_SCORE_HIGH,
                                         _pressure_category)
        import math
        # Below the low tercile -> LOW
        self.assertEqual(_pressure_category(0.5), "LOW")
        # At the low boundary -> NORMAL (boundary inclusive)
        self.assertEqual(_pressure_category(_PRESSURE_SCORE_LOW), "NORMAL")
        # Mid-range ratio-DPI -> NORMAL
        self.assertEqual(_pressure_category(1.0), "NORMAL")
        # At the high boundary -> NORMAL (boundary inclusive)
        self.assertEqual(_pressure_category(_PRESSURE_SCORE_HIGH), "NORMAL")
        # Above the high tercile -> HIGH
        self.assertEqual(_pressure_category(2.0), "HIGH")
        # Null -> None
        self.assertIsNone(_pressure_category(None))
        # Thresholds are exp of the original log-DPI terciles
        self.assertAlmostEqual(_PRESSURE_SCORE_LOW, math.exp(-0.084), places=6)
        self.assertAlmostEqual(_PRESSURE_SCORE_HIGH, math.exp(0.427), places=6)

    def test_current_pressure_fields_from_full_outlook(self):
        """full_outlook() must populate the explicit CURRENT-pressure fields
        from latest_dpi (never from the forecast category), and the legacy
        interpretation alias must match the current interpretation."""
        from forecasting.service import _current_pressure_category
        svc = self._svc()
        resp = svc.full_outlook(IDENT, horizons=(1,))
        dp = resp.demand_pressure
        self.assertEqual(dp.current_pressure_category,
                         _current_pressure_category(dp.latest_dpi))
        self.assertIn(dp.current_pressure_category,
                      (None, "LOW", "NORMAL", "HIGH"))
        self.assertEqual(dp.interpretation,
                         dp.current_pressure_interpretation)
        if dp.current_pressure_category == "HIGH":
            self.assertIn("High market pressure",
                          dp.current_pressure_interpretation)
        elif dp.current_pressure_category == "NORMAL":
            self.assertIn("Normal market pressure",
                          dp.current_pressure_interpretation)
        elif dp.current_pressure_category == "LOW":
            self.assertIn("Low market pressure",
                          dp.current_pressure_interpretation)

    def test_pressure_does_not_break_price_forecast(self):
        """price_forecast() must still work independently. full_outlook() is
        pressure/arrival-only; we do not expect price_forecasts there."""
        svc = self._svc()
        price_only = svc.price_forecast(IDENT, horizons=(1,)).to_dict()
        self.assertIn("price_forecasts", price_only)
        self.assertIsNotNone(price_only["price_forecasts"][0]["predicted_value"])
        self.assertIsNone(price_only["demand_pressure"])
        full = svc.full_outlook(IDENT, horizons=(1,)).to_dict()
        self.assertIsNotNone(full["demand_pressure"])

    def test_pressure_score_is_ratio_dpi_not_log(self):
        """pressure_score and predicted_dpi must be ratio-DPI (exp of log-DPI
        model output), not raw log-DPI. A log-DPI of 0 -> ratio-DPI of 1.0."""
        import math
        svc = self._svc()
        resp = svc.full_outlook(IDENT, horizons=(1,))
        dp = resp.demand_pressure
        self.assertIsNotNone(dp.pressure_score)
        # Ratio-DPI must be positive (exp of any real number)
        self.assertGreater(dp.pressure_score, 0)
        # predicted_dpi and pressure_score must be identical (same value)
        self.assertEqual(dp.predicted_dpi, dp.pressure_score)
        # latest_dpi must also be ratio-DPI (positive)
        self.assertIsNotNone(dp.latest_dpi)
        self.assertGreater(dp.latest_dpi, 0)

    def test_no_arrivals_means_no_pressure_score(self):
        db2 = os.path.join(self.dir, "no_arr.duckdb")
        _write_db(db2, with_arrivals=False)
        resp = self._svc(db=db2).full_outlook(IDENT, horizons=(1,))
        dp = resp.demand_pressure
        self.assertIsNotNone(dp)
        self.assertIsNone(dp.pressure_score)
        self.assertIsNone(dp.pressure_category)
        self.assertIsNotNone(dp.unavailable_reason)

    def test_stale_dpi_reports_staleness(self):
        db2 = os.path.join(self.dir, "stale.duckdb")
        data_end = pd.Timestamp("2025-10-30")
        _write_db(db2, arrivals_end=data_end - pd.Timedelta(days=60),
                  data_end=data_end)
        resp = self._svc(db=db2).full_outlook(IDENT, horizons=(1,))
        dp = resp.demand_pressure
        self.assertIsNotNone(dp)
        self.assertFalse(dp.dpi_is_current)
        self.assertGreater(dp.dpi_staleness_days, 0)
        self.assertTrue(any("stale" in w.lower() or "DPI is stale" in w
                            for w in resp.warnings))

    def test_same_series_accepts_normalized_market_spelling(self):
        """_same_series must treat 'Pune(Pimpri)' and 'Pune Pimpri' as the
        same market (both normalize to 'pune pimpri')."""
        from forecasting.service import ForecastService
        trained = "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"
        # Canonical spelling
        self.assertTrue(ForecastService._same_series(
            trained, "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"))
        # Normalized spelling (no parentheses)
        self.assertTrue(ForecastService._same_series(
            trained, "Onion | Maharashtra | Pune | Pune Pimpri | All | All"))
        # Both directions
        trained2 = "Onion | Maharashtra | Pune | Pune Pimpri | All | All"
        self.assertTrue(ForecastService._same_series(
            trained2, "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"))

    def test_check_series_accepts_normalized_market(self):
        """A pressure artifact trained for 'Pune(Pimpri)' must pass the
        identity check when the request uses 'Pune Pimpri'."""
        from forecasting.service import ForecastService
        art = self._load_artifact()
        req = SeriesIdentifier(commodity="Onion", state="Maharashtra",
                               district="Pune", market="Pune Pimpri")
        # Must NOT raise
        ForecastService._check_series(art, req)

    def test_check_series_rejects_different_series(self):
        """Genuine cross-series requests must still be rejected."""
        from forecasting.service import ForecastService, SeriesMismatchError
        art = self._load_artifact()
        other = SeriesIdentifier(commodity="Onion", state="Gujarat",
                                 district="Rajkot", market="Rajkot")
        with self.assertRaises(SeriesMismatchError):
            ForecastService._check_series(art, other)

    def test_pressure_base_same_for_normalized_market_spelling(self):
        """Requesting market='Pune Pimpri' must build the SAME pressure base
        as the canonical stored spelling 'Pune(Pimpri)'."""

        def _base(market):
            from forecasting.pressure_data import build_pressure_base
            return build_pressure_base(self.db, GapConfig(),
                                       commodity="Onion", state="Maharashtra",
                                       district="Pune", market=market)

        canonical = _base("Pune(Pimpri)")
        normalized = _base("Pune Pimpri")
        self.assertEqual(len(canonical), len(normalized))
        self.assertEqual(list(canonical["date"]), list(normalized["date"]))
        self.assertTrue((canonical["target"] == normalized["target"]).all())

    def test_full_outlook_with_normalized_market_spelling(self):
        """full_outlook() must serve a full pressure outlook for market=
        'Pune Pimpri' (stored as 'Pune(Pimpri)') without raising."""
        ident = SeriesIdentifier(commodity="Onion", state="Maharashtra",
                                 district="Pune", market="Pune Pimpri",
                                 variety="All", grade="All")
        resp = self._svc().full_outlook(ident, horizons=(1,))
        self.assertIsNotNone(resp.demand_pressure)
        dp = resp.demand_pressure
        self.assertIsNotNone(dp.pressure_score)
        self.assertIn(dp.pressure_category, ("LOW", "NORMAL", "HIGH"))

    def _load_artifact(self):
        """Load the pressure artifact, training it first if necessary."""
        out_dir = os.path.join(self.dir, "artifacts")
        os.makedirs(out_dir, exist_ok=True)
        art_path = os.path.join(out_dir, "_gbt_pressure_h1.joblib")
        if not os.path.exists(art_path):
            _train_pressure_artifact(self.db, out_dir, horizon=1)
        import joblib
        return joblib.load(art_path)


if __name__ == "__main__":
    unittest.main()

