"""Deterministic tests for empirical out-of-sample price prediction intervals.

Synthetic data only. Verifies residual calibration, horizon-specific
quantiles, no-future-leakage folding, OOS coverage calculation, interval
ordering, calibration persistence/reload, and interval metadata.
"""

import os
import sys
import tempfile
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.intervals import (  # noqa: E402
    IntervalCalibration, calibrate_from_residuals, evaluate_calibration_oos,
    interval_quality, load_calibration, price_oos_residuals, save_calibration,
)


def _synthetic_base(n_days: int = 1200, start: str = "2021-01-01"):
    """Daily price frame that yields defined h-step targets."""
    rng = np.random.default_rng(3)
    dates = pd.date_range(start, periods=n_days, freq="D")
    price = 1200 + 60 * np.sin(2 * np.pi * np.arange(n_days) / 30) \
        + 8 * np.sin(2 * np.pi * np.arange(n_days) / 90) \
        + rng.normal(0, 6, n_days)
    base = pd.DataFrame({"date": dates, "target": price})
    base["arrival_quantity"] = np.clip(
        rng.lognormal(0.0, 0.5, n_days), 0.1, None)
    base["value_status"] = "observed"
    base.loc[300:304, "target"] = np.nan  # a small gap
    return base


class TestCalibration(unittest.TestCase):
    def test_calibrate_basic(self):
        res = {1: np.array([-2.0, -1.0, 0.0, 1.0, 2.0, 3.0]),
               3: np.array([-10.0, -5.0, 0.0, 5.0, 10.0, 15.0])}
        cals = calibrate_from_residuals(res, quantiles=(0.10, 0.90))
        c1 = cals[1]
        # 10th/90th percentiles of [-2,-1,0,1,2,3] use linear interpolation.
        self.assertAlmostEqual(c1.lo_percentile, -1.5, places=3)
        self.assertAlmostEqual(c1.hi_percentile, 2.5, places=3)
        self.assertEqual(c1.n, 6)
        b = c1.apply(100.0)
        self.assertEqual(b["lower_bound"], 98.5)
        self.assertEqual(b["upper_bound"], 102.5)

    def test_horizon_specific(self):
        res = {1: np.array([-1.0, 0.0, 1.0]),
               7: np.array([-100.0, 0.0, 100.0])}
        cals = calibrate_from_residuals(res, quantiles=(1.0 / 3, 2.0 / 3))
        w1 = cals[1].hi_percentile - cals[1].lo_percentile
        w7 = cals[7].hi_percentile - cals[7].lo_percentile
        self.assertGreater(w7, w1)

    def test_missing_data_raises(self):
        with self.assertRaises(ValueError):
            price_oos_residuals(pd.DataFrame(), horizons=(1,))

    def test_interval_ordering_valid(self):
        c = IntervalCalibration(horizon=1, lo_q=0.10, hi_q=0.90,
                                lo_percentile=-5.0, hi_percentile=5.0, n=10)
        b = c.apply(100.0)
        self.assertLessEqual(b["lower_bound"], 100.0)
        self.assertGreaterEqual(b["upper_bound"], 100.0)
        self.assertLessEqual(b["lower_bound"], b["upper_bound"])


class TestNoFutureLeakage(unittest.TestCase):
    def test_oos_residuals_use_expanding_folds(self):
        base = _synthetic_base()
        resid = price_oos_residuals(base, horizons=(1,), n_folds=4)
        r = resid[1]
        self.assertGreater(len(r), 0)
        self.assertTrue(np.isfinite(r).all())
        # Eval only starts at fold 1, so residuals < full three-quarter space.
        self.assertLess(len(r), int(0.75 * len(base)))

    def test_evaluate_uses_held_out_fold_for_eval(self):
        base = _synthetic_base(n_days=1000)
        oos = evaluate_calibration_oos(base, horizons=(1,), n_folds=4)
        r = oos[1]
        self.assertGreater(r["n_calibration"], 0)
        self.assertGreater(r["n_eval"], 0)
        self.assertIsNotNone(r["coverage_rate"])
        self.assertGreater(r["mean_width"], 0)
        self.assertLessEqual(r["coverage_rate"], 1.0)


class TestCoverage(unittest.TestCase):
    def test_interval_quality(self):
        a = np.array([95.0, 110.0, 130.0, 105.0])
        p = np.array([100.0, 100.0, 120.0, 100.0])
        lo = p - 10.0
        hi = p + 10.0
        q = interval_quality(a, p, lo, hi)
        self.assertEqual(q["n"], 4)
        self.assertEqual(q["coverage_rate"], 1.0)
        self.assertEqual(q["mean_width"], 20.0)
        self.assertEqual(q["median_width"], 20.0)

    def test_interval_quality_filters_nonfinite(self):
        a = np.array([100.0, np.nan])
        p = np.array([100.0, 100.0])
        lo = np.array([90.0, 90.0])
        hi = np.array([110.0, 110.0])
        q = interval_quality(a, p, lo, hi)
        self.assertEqual(q["n"], 1)
        self.assertEqual(q["coverage_rate"], 1.0)


class TestPersistence(unittest.TestCase):
    def test_save_load_roundtrip(self):
        cals = calibrate_from_residuals(
            {1: np.array([-3.0, 0.0, 3.0]), 7: np.array([-9.0, 0.0, 9.0])},
            quantiles=(0.20, 0.80))
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "cal.json")
            save_calibration(cals, path)
            self.assertTrue(os.path.exists(path))
            loaded = load_calibration(path)
        self.assertEqual(set(loaded), {1, 7})
        self.assertAlmostEqual(loaded[1].lo_percentile, cals[1].lo_percentile)
        self.assertAlmostEqual(loaded[7].hi_percentile, cals[7].hi_percentile)
        self.assertEqual(loaded[1].n, 3)


class TestServiceMetadata(unittest.TestCase):
    def test_interval_calibration_metadata_fields(self):
        c = calibrate_from_residuals(
            {1: np.array([-4.0, 0.0, 4.0])}, quantiles=(0.10, 0.90))[1]
        m = c.metadata()
        self.assertEqual(m["interval_method"], "empirical_oos_residual")
        self.assertEqual(m["interval_quantiles"], [0.10, 0.90])
        self.assertEqual(m["calibration_sample_size"], 3)
        self.assertTrue(m["interval_is_empirical"])


if __name__ == "__main__":
    unittest.main()