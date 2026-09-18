"""Unit tests for adaptive model selection and registry safety."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from forecasting.adaptive_forecasting import (  # noqa: E402
    AdaptiveRegistry,
    AdaptiveForecaster,
    MODEL_LAST_VALUE,
    MODEL_MA3,
    MODEL_MA7,
    PROMOTION_FACTOR,
    data_fingerprint,
    select_model,
)


def make_feats(n=180):
    dates = pd.date_range("2020-01-01", periods=n, freq="D")
    values = np.linspace(100.0, 300.0, n)
    return pd.DataFrame({
        "date": dates,
        "target": values,
        "value_status": "observed",
        "modal_price": values,
        "arrival_quantity": values * 2,
        "modal_price_type": "reported",
        "min_price": values - 5,
        "max_price": values + 5,
    })


class TestAdaptiveRegistry(unittest.TestCase):
    def test_fingerprint_changes_when_data_changes(self):
        a = make_feats()
        b = a.copy()
        b.loc[len(b) - 1, "target"] += 1
        self.assertNotEqual(
            data_fingerprint(a, target="modal_price"),
            data_fingerprint(b, target="modal_price"),
        )

    def test_registry_round_trip_is_atomic_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            reg = AdaptiveRegistry(tmp)
            key = reg.key("series", "modal_price", 7)
            reg.put(key, {
                "series_label": "series", "target": "modal_price", "horizon": 7,
                "model": MODEL_MA3, "mae": 1.0, "fingerprint": "abc",
                "artifact_path": None, "evaluated_models": {}, "n_eval": 10,
                "selected_at": "2026-01-01T00:00:00+00:00",
            })
            loaded = reg.get(key)
            self.assertEqual(loaded["model"], MODEL_MA3)
            with open(reg.registry_path, encoding="utf-8") as fh:
                json.load(fh)

    def test_missing_or_corrupt_registry_is_safe(self):
        with tempfile.TemporaryDirectory() as tmp:
            reg = AdaptiveRegistry(tmp)
            Path(reg.registry_path).write_text("not-json", encoding="utf-8")
            self.assertIsNone(reg.get("missing"))


class TestPromotionRule(unittest.TestCase):
    def test_selector_starts_from_ma3_and_promotes_only_by_five_percent(self):
        import forecasting.adaptive_forecasting as af

        original = af._evaluate_model
        try:
            scores = {
                MODEL_LAST_VALUE: 9.6,
                MODEL_MA3: 10.0,
                MODEL_MA7: 9.6,
                "gbt": 9.51,
            }
            af._evaluate_model = lambda feats, model, horizon, folds: (scores[model], 100)
            model, score, evaluated, n = select_model(
                make_feats(2500), series_label="x", target="modal_price", horizon=1
            )
            self.assertEqual(model, MODEL_MA3)
            self.assertEqual(score, 10.0)
            self.assertEqual(PROMOTION_FACTOR, 0.95)
            self.assertEqual(n, 100)

            scores[MODEL_MA7] = 9.49
            model, score, _, _ = select_model(
                make_feats(2500), series_label="x", target="modal_price", horizon=1
            )
            self.assertEqual(model, MODEL_MA7)
            self.assertAlmostEqual(score, 9.49)
        finally:
            af._evaluate_model = original


class TestSafeFallback(unittest.TestCase):
    def test_forecast_has_baseline_fallback_without_historical_folds(self):
        with tempfile.TemporaryDirectory() as tmp:
            forecaster = AdaptiveForecaster(tmp)
            # One year means no walk-forward test fold; selection safely uses MA3.
            feats = make_feats(180).assign(date=pd.date_range("2026-01-01", periods=180))
            result = forecaster.forecast(
                feats,
                series_label="x",
                target="modal_price",
                horizons=[1, 3, 7],
            )
            self.assertEqual([x["model"] for x in result], [MODEL_MA3] * 3)
            self.assertTrue(all(np.isfinite(x["predicted_value"]) for x in result))


if __name__ == "__main__":
    unittest.main()
