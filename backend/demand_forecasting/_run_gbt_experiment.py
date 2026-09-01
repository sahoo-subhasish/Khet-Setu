import json
import numpy as np
from forecasting.dataset import GapConfig, build_dataset
from forecasting.features import add_features
from forecasting.series import SeriesConfig, SeriesKey
from forecasting.demand_pressure import (
    DEMAND_PRESSURE_DISCLAIMER, build_demand_pressure,
    demand_pressure_summary,
)
from forecasting.evaluation import walk_forward_evaluate
from forecasting.model_gbt import tune_gbt, save_model

print("NOTE:", DEMAND_PRESSURE_DISCLAIMER)

cfg = SeriesConfig(
    key=SeriesKey("Onion", "Maharashtra", "Pune", "Pune Pimpri"),
    source="ceda", target="modal_price")
base = build_dataset(cfg, gap_cfg=GapConfig())
dpi = build_demand_pressure(base)
print("summary:", demand_pressure_summary(dpi))

feats = add_features(dpi, horizons=[1, 3, 7], include_arrivals=False)

out = {"summary": demand_pressure_summary(dpi), "horizons": {}}
for h in (1, 3, 7):
    rows = []
    for b in ("last_value", "moving_average", "seasonal_naive"):
        m = walk_forward_evaluate(feats, horizon=h, baseline=b,
                                  min_history=30, start_frac=0.85)
        rows.append({"baseline": b, **m})
    art, m = tune_gbt(feats, horizon=h, series_label=cfg.key.label() + "|DPI")
    save_model(art, f"data/_gbt_dpi_h{h}.joblib")
    out["horizons"][h] = {
        "baselines": rows,
        "gbt": m["models"]["gbt_ml"],
        "gbt_strict": m["models_strict_observed"]["gbt_ml"],
        "validation_mae": m["validation_mae"],
        "best_combo": m["best_combo"],
        "best_iteration": m["best_iteration"],
        "split": art.split_sizes,
        "imputation": art.imputation.__dict__,
    }
    print(f"--- DPI h{h}: gbt mae {m['models']['gbt_ml']['mae']:.3f} "
          f"val {m['validation_mae']:.3f} combo {m['best_combo']}")

with open("_dpi_experiment_out.json", "w") as f:
    json.dump(out, f, indent=2, default=str)
print("saved _dpi_experiment_out.json")


