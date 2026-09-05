"""Focused tests: pressure data builder, categories, leakage, training."""

import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


def _base(n=400, start="2024-01-01", gap=(150, 158)):
    """Synthetic base frame: date/target/value_status/arrival_quantity."""
    dates = pd.date_range(start, periods=n, freq="D")
    price = 1000 + 30 * np.sin(np.arange(n) / 20) + np.arange(n) * 0.2
    arrivals = np.clip(50 + 10 * np.cos(np.arange(n) / 15)
                       + np.random.default_rng(7).normal(0, 3, n), 1, None)
    status = np.array(["observed"] * n, dtype=object)
    price[gap[0]:gap[1]] = np.nan
    status[gap[0]:gap[1]] = "missing"
    return pd.DataFrame({"date": dates, "target": price,
                         "value_status": status,
                         "arrival_quantity": arrivals})


class TestPressureCategories(unittest.TestCase):
    def test_thresholds_derived_from_distribution(self):
        from forecasting.pressure_data import pressure_categories, categorize
        scores = pd.Series(np.random.default_rng(3).normal(0, 1, 900))
        thr = pressure_categories(scores)
        self.assertLess(thr["low"], thr["high"])
        cats = categorize(scores, thr)
        counts = cats.value_counts()
        # terciles: each bucket roughly a third (allow slack)
        for bucket in ("LOW", "NORMAL", "HIGH"):
            self.assertGreater(counts.get(bucket, 0), 900 * 0.25)
            self.assertLess(counts.get(bucket, 0), 900 * 0.42)

    def test_categorize_null_stays_null(self):
        from forecasting.pressure_data import pressure_categories, categorize
        thr = pressure_categories(pd.Series([0.0, 1.0, 2.0]))
        cats = categorize(pd.Series([np.nan, 0.1, 1.9]), thr)
        self.assertIsNone(cats.iloc[0])
        self.assertEqual(cats.iloc[1], "LOW")
        self.assertEqual(cats.iloc[2], "HIGH")

    def test_disclaimer_present(self):
        from forecasting.pressure_data import PRESSURE_DISCLAIMER
        self.assertIn("estimated proxy", PRESSURE_DISCLAIMER)
        self.assertIn("not measured buyer demand", PRESSURE_DISCLAIMER)


class TestDpiCausality(unittest.TestCase):
    def test_dpi_uses_only_trailing_data(self):
        from forecasting.demand_pressure import build_demand_pressure
        base = _base()
        spike_day = base["date"].iloc[-1]
        base.loc[base["date"] == spike_day, "target"] = 1e9  # future spike
        dpi = build_demand_pressure(base.copy(), variant="log")
        pre = dpi[dpi["date"] == spike_day - pd.Timedelta(days=1)].iloc[0]
        self.assertLess(abs(pre["target"]), 10.0)  # spike not seen at t-1

    def test_gap_not_filled_into_dpi(self):
        """DPI stays undefined across a long price gap (no fabrication)."""
        from forecasting.demand_pressure import build_demand_pressure
        base = _base()
        dpi = build_demand_pressure(base.copy(), variant="log")
        inside = dpi["target"].iloc[151:157]
        self.assertTrue(inside.isna().all())


class TestTargets(unittest.TestCase):
    def test_targets_h1_h3_h7_no_leakage(self):
        from forecasting.features import add_features
        base = _base()
        base["date"] = pd.to_datetime(base["date"])
        feats = add_features(base.copy(), horizons=[1, 3, 7],
                             include_arrivals=False)
        for h in (1, 3, 7):
            t = feats[f"target_{h}d"]
            # target at t+h must equal the price h rows ahead (causal shift)
            self.assertTrue(np.allclose(t[~t.isna()].values,
                                        base["target"].shift(-h).loc[
                                            t[~t.isna()].index].values))


class TestPressureTrainingSmall(unittest.TestCase):
    def test_train_predict_ratio_and_log(self):
        from forecasting.demand_pressure import build_demand_pressure
        from forecasting.features import add_features
        from forecasting.model_gbt import add_imputation_indicators
        from forecasting.walk_forward import WalkForwardWindow, evaluate_window
        base = _base(n=700, start="2022-01-01", gap=(300, 305))
        fr = add_imputation_indicators(add_features(
            build_demand_pressure(base.copy(), variant="ratio"),
            horizons=[1], include_arrivals=False))
        fl = add_imputation_indicators(add_features(
            build_demand_pressure(base.copy(), variant="log"),
            horizons=[1], include_arrivals=False))
        w = WalkForwardWindow("t", "2022-01-01", "2023-06-30",
                              "2023-07-01", "2023-12-31")
        rows = evaluate_window(fr, fl, w, horizons=[1])
        models = {r["model"] for r in rows}
        self.assertEqual(models, {"gbt_ratio_dpi", "gbt_log_dpi",
                                  "last_value", "moving_average",
                                  "seasonal_naive"})
        for r in rows:
            self.assertGreater(r["n_eval"], 0)
            self.assertTrue(np.isfinite(r["mae"]))


if __name__ == "__main__":
    unittest.main()
