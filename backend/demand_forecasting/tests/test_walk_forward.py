"""Deterministic tests for the walk-forward / rolling-backtest evaluation.

Synthetic data only. Verifies: chronological window generation, no overlap
between train/validation/test, no future leakage in window splitting,
identical evaluation row sets across compared models, and correct
aggregation of walk-forward metrics.
"""

import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.walk_forward import (  # noqa: E402
    WalkForwardWindow, default_windows, evaluate_window, split_window,
    summarize,
)


def _synthetic_dpi_feats(n_days: int = 1500, start: str = "2021-01-01"):
    """Synthetic ratio/log DPI FEATURE frames sharing one date grid.

    Built via the real demand-pressure + feature pipeline so the frames look
    exactly like production inputs.
    """
    from forecasting.demand_pressure import build_demand_pressure
    from forecasting.features import add_features
    rng = np.random.default_rng(7)
    dates = pd.date_range(start, periods=n_days, freq="D")
    price = 1000 + 50 * np.sin(2 * np.pi * np.arange(n_days) / 30) \
        + rng.normal(0, 3, n_days)
    arrivals = np.clip(rng.lognormal(0.0, 0.5, n_days), 0.1, None)
    base = pd.DataFrame({"date": dates, "target": price,
                         "arrival_quantity": arrivals})
    base["value_status"] = "observed"
    base.loc[400:406, "arrival_quantity"] = np.nan   # short gap
    ratio = build_demand_pressure(base, variant="ratio")
    logd = build_demand_pressure(base, variant="log")
    horizons = [1, 3, 7]
    return (add_features(ratio, horizons=horizons, include_arrivals=False),
            add_features(logd, horizons=horizons, include_arrivals=False))


WINDOWS = default_windows((2022, 2023, 2024))


class TestWindowGeneration(unittest.TestCase):
    def test_default_windows_are_chronological_yearly(self):
        ws = default_windows((2023, 2024, 2025))
        self.assertEqual([w.name for w in ws],
                         ["A_test_2023", "B_test_2024", "C_test_2025"])
        for w in ws:
            self.assertEqual(w.test_start[:4], w.name[-4:])
            self.assertEqual(w.train_end, f"{int(w.test_start[:4]) - 1}-12-31")
            self.assertLess(w.train_end, w.test_start)

    def test_split_window_no_overlap_train_val_test(self):
        feats, _ = _synthetic_dpi_feats()
        for w in WINDOWS:
            tr, va, te = split_window(feats, w)
            self.assertGreater(len(tr), 0)
            self.assertGreater(len(va), 0)
            self.assertEqual(
                pd.to_datetime(tr["date"]).max(),
                pd.to_datetime(va["date"]).min() - pd.Timedelta(days=1))
            if len(te):
                self.assertLess(pd.to_datetime(va["date"]).max(),
                                pd.to_datetime(te["date"]).min())
                self.assertGreaterEqual(
                    pd.to_datetime(te["date"]).min(), pd.Timestamp(w.test_start))

    def test_window_test_block_fully_inside_test_year(self):
        feats, _ = _synthetic_dpi_feats()
        for w in WINDOWS:
            _, _, te = split_window(feats, w)
            if len(te):
                years = set(pd.to_datetime(te["date"]).dt.year)
                self.assertEqual(years, {int(w.test_start[:4])})


class TestNoFutureLeakage(unittest.TestCase):
    def test_evaluation_only_uses_test_year_rows(self):
        feats, logf = _synthetic_dpi_feats()
        for w in WINDOWS:
            rows = evaluate_window(feats, logf, w, horizons=[1])
            for r in rows:
                self.assertGreaterEqual(r["test_start"], w.test_start)

    def test_validation_block_ends_before_test_block(self):
        """Structural leakage guarantee: nothing fitted reaches the test year."""
        feats, logf = _synthetic_dpi_feats()
        for w in WINDOWS:
            _, va, _ = split_window(feats, w)
            self.assertLess(pd.to_datetime(va["date"]).max(),
                            pd.Timestamp(w.test_start))


class TestIdenticalRowSets(unittest.TestCase):
    def test_all_models_share_eval_rows_and_n(self):
        feats, logf = _synthetic_dpi_feats()
        w = WINDOWS[1]
        rows = evaluate_window(feats, logf, w, horizons=[1, 3])
        d = pd.DataFrame(rows)
        for h, g in d.groupby("horizon"):
            self.assertEqual(g["n_eval"].nunique(), 1)
            self.assertEqual(g["n_strict"].nunique(), 1)
            self.assertEqual(g["train_size"].nunique(), 1)
            self.assertEqual(set(g["model"]),
                             {"gbt_ratio_dpi", "gbt_log_dpi", "last_value",
                              "moving_average", "seasonal_naive"})

    def test_strict_never_exceeds_eval(self):
        feats, logf = _synthetic_dpi_feats()
        rows = evaluate_window(feats, logf, WINDOWS[1], horizons=[1])
        for r in rows:
            self.assertLessEqual(r["n_strict"], r["n_eval"])


class TestAggregation(unittest.TestCase):
    @staticmethod
    def _rows():
        rows = []
        for w, log_mae, ref_mae in (("A", 0.10, 0.20), ("B", 0.30, 0.20)):
            for h in (1, 3):
                rows.append({"window": w, "horizon": h, "model": "gbt_log_dpi",
                             "mae": log_mae, "rmse": log_mae * 1.2,
                             "smape": 5.0, "n_eval": 100, "n_strict": 90,
                             "strict_mae": log_mae, "strict_rmse": log_mae * 1.2,
                             "selected": None})
                rows.append({"window": w, "horizon": h, "model": "moving_average",
                             "mae": ref_mae, "rmse": ref_mae * 1.2,
                             "smape": 6.0, "n_eval": 100, "n_strict": 90,
                             "strict_mae": ref_mae, "strict_rmse": ref_mae * 1.2,
                             "selected": None})
        return rows

    def test_summarize_counts_and_wins(self):
        s = summarize(self._rows())
        by = {(r["model"], r["horizon"]): r for r in s["per_model_horizon"]}
        self.assertAlmostEqual(by[("gbt_log_dpi", 1)]["avg_mae"], 0.20)
        self.assertAlmostEqual(by[("gbt_log_dpi", 1)]["median_mae"], 0.20)
        v = s["vs_reference"]["1d|gbt_log_dpi"]
        self.assertEqual(v["wins_vs_ref"], 1)
        self.assertEqual(v["n_windows"], 2)
        self.assertAlmostEqual(v["per_window_improvement_pct"]["A"], 50.0)
        self.assertAlmostEqual(v["per_window_improvement_pct"]["B"], -50.0)
        self.assertEqual(s["wins_by_horizon"][1]["gbt_log_dpi"], 1)

    def test_summarize_empty(self):
        self.assertIn("error", summarize([]))


class TestEndToEndSmallWindow(unittest.TestCase):
    def test_evaluate_window_returns_expected_models(self):
        feats, logf = _synthetic_dpi_feats(900)
        w = WalkForwardWindow("T_test_2023", "1900-01-01", "2022-12-31",
                              "2023-01-01", "2023-12-31")
        rows = evaluate_window(feats, logf, w, horizons=[1])
        d = pd.DataFrame(rows)
        self.assertEqual(len(d), 5)
        self.assertTrue((d["n_eval"] > 0).all())
        self.assertTrue((d["mae"] >= 0).all())


if __name__ == "__main__":
    unittest.main()

