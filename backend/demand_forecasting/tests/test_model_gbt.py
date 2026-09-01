"""Deterministic unit tests for the LightGBM forecaster (model_gbt).

Synthetic data only -- no live APIs, no DuckDB, no real Parquet dataset.
A seeded sine-wave + noise series gives a learnable signal so the model
can be verified to train, predict, persist and reload deterministically.
"""

import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.model_gbt import (  # noqa: E402
    GBTConfig, ImputationCounts, TrainedGBT, add_imputation_indicators,
    evaluate_against_baselines, feature_columns, load_model, make_supervised,
    save_model, train_gbt,
)
from forecasting.features import add_features  # noqa: E402


def _synthetic_feats(n: int = 400, with_imputed: bool = True) -> pd.DataFrame:
    """Daily sine-wave price series with the causal feature set applied."""
    rng = np.random.default_rng(7)
    dates = pd.date_range("2023-01-01", periods=n, freq="D")
    target = 1000 + 80 * np.sin(2 * np.pi * np.arange(n) / 30) \
        + rng.normal(0, 3, n)
    df = pd.DataFrame({"date": dates, "target": target})
    if with_imputed:
        # fill a stretch of days as imputed (gap-filled) values
        df.loc[50:59, "target"] = df.loc[49, "target"]
    df["value_status"] = "observed"
    if with_imputed:
        df.loc[50:59, "value_status"] = "imputed"
    return add_features(df, horizons=(1, 3, 7), include_arrivals=False)


class TestFeatureSelection(unittest.TestCase):
    def test_no_future_or_audit_columns_in_features(self):
        feats = _synthetic_feats()
        cols = feature_columns(feats)
        self.assertNotIn("target", cols)
        self.assertNotIn("date", cols)
        self.assertNotIn("value_status", cols)
        self.assertNotIn("modal_price", cols)
        for c in cols:
            self.assertFalse(c.startswith("target_"),
                             f"future target {c} leaked into features")
        self.assertIn("lag_1", cols)
        self.assertIn("rolling_mean_7", cols)
        self.assertIn("day_of_week", cols)

    def test_indicators_added_and_excluded_from_leakage(self):
        feats = _synthetic_feats()
        data = add_imputation_indicators(feats)
        self.assertIn("target_is_imputed", data.columns)
        # indicator is a legitimate feature (known at t), future target is not
        self.assertIn("target_is_imputed", feature_columns(data))
        self.assertNotIn("target_1d", feature_columns(data))


class TestSupervisedAndSplit(unittest.TestCase):
    def test_make_supervised_shapes_and_strict_mask(self):
        data = _synthetic_feats()
        X, y, strict = make_supervised(data, horizon=3)
        self.assertEqual(len(X), len(data))
        self.assertEqual(len(y), len(data))
        self.assertEqual(strict.dtype.kind, "b")
        # strict mask must be a subset of non-NaN targets
        self.assertTrue((strict <= y.notna()).all())

    def test_chronological_split_order_preserved(self):
        from forecasting.evaluation import temporal_split
        data = _synthetic_feats()
        split = temporal_split(data, train_frac=0.7, val_frac=0.15)
        self.assertLess(split.train["date"].max(),
                        split.validation["date"].min())
        self.assertLess(split.validation["date"].max(),
                        split.test["date"].min())
        self.assertEqual(len(split.train), 280)
        self.assertEqual(len(split.validation), 60)


class TestTrainingPipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.feats = _synthetic_feats()
        cls.artifact, cls.metrics = train_gbt(
            cls.feats, horizon=3, series_label="test|series",
            config=GBTConfig(n_estimators=40, seed=42))

    def test_training_pipeline_produces_artifact(self):
        self.assertIsInstance(self.artifact, TrainedGBT)
        self.assertEqual(self.artifact.horizon, 3)
        self.assertGreater(self.artifact.train_time_sec, 0)
        self.assertEqual(self.artifact.split_sizes["train"], 280)

    def test_prediction_shape(self):
        preds = self.artifact.predict_matrix(self.feats)
        self.assertEqual(len(preds), len(self.feats))
        self.assertTrue(np.isfinite(preds).all())

    def test_deterministic_seed(self):
        artifact2, _ = train_gbt(
            self.feats, horizon=3, series_label="test|series",
            config=GBTConfig(n_estimators=40, seed=42))
        np.testing.assert_allclose(
            self.artifact.predict_matrix(self.feats),
            artifact2.predict_matrix(self.feats))

    def test_baseline_comparison_structure(self):
        m = self.metrics
        for name in ("gbt_ml", "last_value", "moving_average", "seasonal_naive"):
            self.assertIn(name, m["models"])
            self.assertIn("mae", m["models"][name])
            self.assertIn("smape", m["models"][name])
        self.assertIn("models_strict_observed", m)


class TestPersistenceAndImputation(unittest.TestCase):
    def test_save_reload_roundtrip(self):
        feats = _synthetic_feats(n=200)
        artifact, _ = train_gbt(
            feats, horizon=1, config=GBTConfig(n_estimators=10))
        path = os.path.join("data", "_test_gbt_model.joblib")
        os.makedirs("data", exist_ok=True)
        try:
            save_model(artifact, path)
            loaded = load_model(path)
            self.assertEqual(loaded.horizon, artifact.horizon)
            self.assertEqual(loaded.feature_names, artifact.feature_names)
            np.testing.assert_allclose(
                loaded.predict_matrix(feats), artifact.predict_matrix(feats))
        finally:
            if os.path.exists(path):
                os.remove(path)

    def test_imputation_counts_reported_not_hidden(self):
        feats = _synthetic_feats()
        artifact, metrics = train_gbt(
            feats, horizon=1, config=GBTConfig(n_estimators=10))
        imp = artifact.imputation
        self.assertIsInstance(imp, ImputationCounts)
        self.assertEqual(imp.train_imputed, 10)  # the 10 imputed days
        self.assertGreaterEqual(metrics["n_strict_observed"], 0)
        self.assertLessEqual(metrics["n_strict_observed"], metrics["n_eval"])


class TestTuning(unittest.TestCase):
    def test_tune_selects_on_validation_only_and_evaluates_once(self):
        from forecasting.model_gbt import tune_gbt
        feats = _synthetic_feats()
        grid = (
            {"num_leaves": 7, "learning_rate": 0.1,
             "min_child_samples": 10, "reg_lambda": 1.0},
            {"num_leaves": 15, "learning_rate": 0.1,
             "min_child_samples": 10, "reg_lambda": 1.0},
        )
        artifact, metrics = tune_gbt(
            feats, horizon=3, series_label="t|s", grid=grid,
            max_estimators=30, stopping_rounds=10)
        self.assertEqual(len(metrics["trials"]), 2)
        self.assertIn("validation_mae", metrics)
        self.assertIn("best_combo", metrics)
        self.assertIn(metrics["best_combo"], [dict(c) for c in grid])
        # best combo = lowest validation MAE (validation-only selection)
        best_val = min(t["validation_mae"] for t in metrics["trials"])
        self.assertEqual(metrics["validation_mae"], best_val)
        self.assertIsInstance(artifact, TrainedGBT)


if __name__ == "__main__":
    unittest.main()
