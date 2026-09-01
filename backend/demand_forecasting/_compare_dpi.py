"""FAIR comparison: ratio-DPI vs log-DPI vs baselines.

Both variants share the same benchmark series, temporal split, and
evaluation rows; all metrics are computed in DPI (ratio) space. For the log
model we train in log space (its natural, stable space, selected by log-space
validation) but invert predictions via exp() and evaluate against the SAME
ratio-space actuals and ratio-space baselines -- so MAE/RMSE are perfectly
comparable to the ratio model and to the baselines.
"""
import dataclasses
import json

import numpy as np

from forecasting.dataset import GapConfig, build_dataset
from forecasting.series import SeriesConfig, SeriesKey
from forecasting.features import add_features
from forecasting.demand_pressure import build_demand_pressure
from forecasting.model_gbt import (
    add_imputation_indicators, evaluate_against_baselines, tune_gbt,
)

HORIZONS = (1, 3, 7)


class _Exp:
    """Wraps a log-target model so predictions are exp()'ed to ratio space."""

    def __init__(self, inner):
        self.inner = inner

    def predict(self, X):
        return np.exp(self.inner.predict(X))


cfg = SeriesConfig(
    key=SeriesKey("Onion", "Maharashtra", "Pune", "Pune Pimpri"),
    source="ceda")
base = build_dataset(cfg, gap_cfg=GapConfig())

ratio_frame = build_demand_pressure(base, variant="ratio")
log_frame = build_demand_pressure(base, variant="log")
feats_ratio = add_features(ratio_frame, horizons=HORIZONS)
feats_log = add_features(log_frame, horizons=HORIZONS)

out = {}
for h in HORIZONS:
    # --- ratio model: train + evaluate entirely in ratio space.
    art_r, m_r = tune_gbt(feats_ratio, horizon=h, series_label="DPI-ratio")
    # --- log model: train in log space (validation selection in log space),
    #     then evaluate once on the ratio frame with exp-inverted predictions.
    art_l, _m_l = tune_gbt(feats_log, horizon=h, series_label="DPI-log")
    art_l_ratio = dataclasses.replace(art_l, model=_Exp(art_l.model))
    m_l_ratio = evaluate_against_baselines(
        art_l_ratio, add_imputation_indicators(feats_ratio), horizon=h)

    out[f"h{h}"] = {
        "ratio": {
            "test": m_r["models"]["gbt_ml"],
            "test_strict": m_r["models_strict_observed"]["gbt_ml"],
            "moving_average": m_r["models"]["moving_average"],
            "last_value": m_r["models"]["last_value"],
            "validation_mae": m_r["validation_mae"],
            "best_combo": m_r["best_combo"],
            "best_iter": m_r["best_iteration"],
            "n_eval": m_r["n_eval"],
            "n_strict": m_r["n_strict_observed"],
        },
        "log": {
            "test": m_l_ratio["models"]["gbt_ml"],
            "test_strict": m_l_ratio["models_strict_observed"]["gbt_ml"],
            "moving_average": m_l_ratio["models"]["moving_average"],
            "last_value": m_l_ratio["models"]["last_value"],
            "validation_mae": _m_l["validation_mae"],
            "best_combo": _m_l["best_combo"],
            "best_iter": _m_l["best_iteration"],
            "n_eval": m_l_ratio["n_eval"],
            "n_strict": m_l_ratio["n_strict_observed"],
        },
    }
    print(f"=== h{h} ===\n{json.dumps(out[f'h{h}'], indent=1)}\n")

json.dump(out, open("_dpi_fair_compare.json", "w"), indent=2, default=str)
print("saved _dpi_fair_compare.json")