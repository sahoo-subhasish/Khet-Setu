"""Deterministic tests for the Demand Pressure PROXY target module.

Synthetic data only. Verifies: causality of the index, explicit missing
handling (no manufactured targets), the estimated/proxy labeling, frame
compatibility with the existing feature/baseline/GBT pipeline, and a small
end-to-end train/predict smoke.
"""

import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.demand_pressure import (  # noqa: E402
    DEMAND_PRESSURE_DISCLAIMER, build_demand_pressure,
    demand_pressure_summary,
)
from forecasting.features import add_features  # noqa: E402
from forecasting.model_gbt import GBTConfig, train_gbt  # noqa: E402


def _synthetic_base(n: int = 300) -> pd.DataFrame:
    """Daily price + arrivals frame with a deliberate arrival gap."""
    rng = np.random.default_rng(11)
    dates = pd.date_range("2023-01-01", periods=n, freq="D")
    price = 1000 + 50 * np.sin(2 * np.pi * np.arange(n) / 30) \
        + rng.normal(0, 2, n)
    arrivals = np.clip(rng.lognormal(0.0, 0.5, n), 0.1, None)
    df = pd.DataFrame({
        "date": dates, "target": price, "arrival_quantity": arrivals,
    })
    df["value_status"] = "observed"
    df.loc[100:124, "arrival_quantity"] = np.nan  # 25-day arrival gap
    return df


class TestDemandPressureConstruction(unittest.TestCase):
    def test_disclaimer_present_and_explicit(self):
        text = DEMAND_PRESSURE_DISCLAIMER.lower()
        for token in ("proxy", "estimated", "supply", "not demand"):
            self.assertIn(token, text)

    def test_dpi_is_causal_trailing_windows_only(self):
        base = _synthetic_base()
        dpi = build_demand_pressure(base)
        # Recompute day 200 by hand using ONLY rows <= 200.
        i = 200
        p = base["target"].astype(float)
        q = base["arrival_quantity"].astype(float)
        pn = p.iloc[i - 29:i + 1].mean()
        qn = q.iloc[i - 29:i + 1].mean()
        expected = (p.iloc[i] / pn) / (q.iloc[i] / qn)
        self.assertAlmostEqual(float(dpi["target"].iloc[i]), float(expected),
                               places=10)

    def test_no_targets_manufactured_across_arrival_gaps(self):
        base = _synthetic_base()
        dpi = build_demand_pressure(base)
        gap_rows = dpi.iloc[100:125]
        self.assertTrue(gap_rows["target"].isna().all())
        self.assertTrue((gap_rows["value_status"] == "missing").all())

    def test_warmup_days_undefined(self):
        base = _synthetic_base()
        dpi = build_demand_pressure(base)
        self.assertTrue(dpi["target"].iloc[:14].isna().all())

    def test_summary_shape(self):
        dpi = build_demand_pressure(_synthetic_base())
        s = demand_pressure_summary(dpi)
        self.assertIn("n_defined", s)
        self.assertIn("coverage_pct", s)
        self.assertGreater(s["n_defined"], 0)

    def test_rejects_missing_required_columns(self):
        with self.assertRaises(KeyError):
            build_demand_pressure(pd.DataFrame({"date": [1]}))

    def test_scale_free_ratio(self):
        """Scaling prices AND arrivals by the same factor keeps DPI fixed."""
        base = _synthetic_base()
        scaled = base.copy()
        scaled["target"] = base["target"] * 2
        scaled["arrival_quantity"] = base["arrival_quantity"] * 2
        d1 = build_demand_pressure(base)
        d2 = build_demand_pressure(scaled)
        pd.testing.assert_series_equal(d1["target"], d2["target"],
                                       check_names=False)


class TestDemandPressureProvenance(unittest.TestCase):
    """Explicit provenance columns: price / arrival / dpi value status."""

    @staticmethod
    def _controllable_base(n: int = 260):
        """Single imputed price at idx 60; missing arrival at idx 150."""
        rng = np.random.default_rng(3)
        dates = pd.date_range("2023-01-01", periods=n, freq="D")
        price = 1000 + 50 * np.sin(2 * np.pi * np.arange(n) / 30) \
            + rng.normal(0, 2, n)
        arrivals = np.clip(rng.lognormal(0.0, 0.5, n), 0.1, None)
        df = pd.DataFrame({"date": dates, "target": price,
                           "arrival_quantity": arrivals})
        df["value_status"] = "observed"
        # impute one price (gap-filled), keep that arrival observed
        df.loc[60, "target"] = df.loc[59, "target"]
        df.loc[60, "value_status"] = "imputed"
        # a fully observed price day with a MISSING arrival
        df.loc[150, "arrival_quantity"] = np.nan
        return df

    def test_provenance_columns_present(self):
        dpi = build_demand_pressure(self._controllable_base())
        for col in ("price_value_status", "arrival_value_status",
                    "dpi_value_status", "value_status"):
            self.assertIn(col, dpi.columns)

    def test_observed_price_observed_arrival_observed_dpi(self):
        dpi = build_demand_pressure(self._controllable_base())
        # idx 200 is far from the imputed price and has a real arrival
        r = dpi.iloc[200]
        self.assertEqual(r["price_value_status"], "observed")
        self.assertEqual(r["arrival_value_status"], "observed")
        self.assertEqual(r["dpi_value_status"], "observed")
        self.assertTrue(pd.notna(r["target"]))

    def test_imputed_price_observed_arrival_is_not_strict(self):
        dpi = build_demand_pressure(self._controllable_base())
        r = dpi.iloc[60]  # price imputed at t
        self.assertEqual(r["price_value_status"], "imputed")
        self.assertEqual(r["arrival_value_status"], "observed")
        # dpi must NOT be 'observed' (never treat imputed input as observed)
        self.assertIn(r["dpi_value_status"], ("imputed", "derived"))
        r2 = dpi.iloc[75]  # price imputed somewhere in the trailing window
        self.assertEqual(r2["price_value_status"], "imputed")
        self.assertIn(r2["dpi_value_status"], ("imputed", "derived"))

    def test_missing_arrival_missing_dpi(self):
        dpi = build_demand_pressure(self._controllable_base())
        r = dpi.iloc[150]
        self.assertEqual(r["arrival_value_status"], "missing")
        self.assertEqual(r["dpi_value_status"], "missing")
        self.assertTrue(pd.isna(r["target"]))

    def test_provenance_survives_feature_target_creation(self):
        dpi = build_demand_pressure(self._controllable_base())
        feats = add_features(dpi, horizons=(1, 3, 7), include_arrivals=False)
        self.assertIn("dpi_value_status", feats.columns)
        self.assertIn("price_value_status", feats.columns)
        # a future target across the missing-arrival day must be NaN
        missing_idx = feats.index[feats["dpi_value_status"] == "missing"][0]
        self.assertTrue(pd.isna(feats["target_1d"].iloc[missing_idx]))

    def test_strict_eval_excludes_imputed_price(self):
        """Strict masks follow dpi_value_status, not just notna."""
        dpi = build_demand_pressure(self._controllable_base())
        strict = dpi["dpi_value_status"].eq("observed") & dpi["target"].notna()
        # the imputed-price row must not be strictly observed
        self.assertFalse(strict.iloc[60])
        # the missing-arrival row is excluded entirely
        self.assertFalse(dpi["target"].notna().iloc[150])


class TestDemandPressureModeling(unittest.TestCase):
    def test_end_to_end_features_baselines_model(self):
        dpi = build_demand_pressure(_synthetic_base(400))
        feats = add_features(dpi, horizons=(1, 3), include_arrivals=False)
        artifact, metrics = train_gbt(
            feats, horizon=1, config=GBTConfig(n_estimators=20))
        self.assertEqual(artifact.horizon, 1)
        self.assertIn("gbt_ml", metrics["models"])
        self.assertIn("moving_average", metrics["models"])
        preds = artifact.predict_matrix(feats)
        self.assertEqual(len(preds), len(feats))
        for c in artifact.feature_names:
            # only the imputation indicator may carry the target_ prefix
            self.assertTrue(
                not c.startswith("target_") or c == "target_is_imputed",
                f"future column leaked into features: {c}")


class TestDemandPressureVariants(unittest.TestCase):
    def test_log_variant_is_invertible_to_ratio(self):
        base = _synthetic_base()
        ratio = build_demand_pressure(base, variant="ratio")
        logf = build_demand_pressure(base, variant="log")
        mask = ratio["target"].notna()
        np.testing.assert_allclose(np.exp(logf["target"][mask]),
                                   ratio["target"][mask],
                                   rtol=1e-9, atol=1e-9)

    def test_log_variant_bounds_the_distribution(self):
        """A heavy-tail ratio (tiny arrival norm) is tamed by log."""
        rng = np.random.default_rng(1)
        dates = pd.date_range("2023-01-01", periods=200, freq="D")
        price = 1000 + 0 * np.arange(200)  # flat price -> norm ~ const
        arrivals = np.clip(rng.lognormal(0.0, 0.4, 200), 0.1, None)
        base = pd.DataFrame({"date": dates, "target": price.astype(float),
                             "arrival_quantity": arrivals,
                             "value_status": "observed"})
        # a few days of near-zero arrivals -> tiny 30-day norm -> ratio explodes
        base.loc[[30, 61, 92, 123, 154], "arrival_quantity"] = 0.001
        ratio = build_demand_pressure(base, variant="ratio")
        logf = build_demand_pressure(base, variant="log")
        r = ratio["target"].dropna()
        l = logf["target"].dropna()
        self.assertLess(float(l.std()), float(r.std()))
        self.assertTrue(np.isfinite(l).all())

    def test_winsorize_option_documented_and_applied(self):
        base = _synthetic_base()
        raw = build_demand_pressure(base, variant="ratio")
        wins = build_demand_pressure(base, variant="ratio",
                                     winsorize=(0.5, 2.0))
        w = wins["dpi_ratio"].dropna()
        r = raw["dpi_ratio"].dropna()
        self.assertTrue((w <= 2.0 + 1e-9).all())
        self.assertTrue((w >= 0.5 - 1e-9).all())
        # heavy tails present -> winsorizing changes the max
        self.assertNotEqual(float(r.max()), float(w.max()))


if __name__ == "__main__":
    unittest.main()
