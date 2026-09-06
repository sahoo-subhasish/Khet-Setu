"""Train FINAL production Market Demand Pressure models (AGMARKNET-direct only).

Trains one LightGBM per horizon (1/3/7) on ALL available AGMARKNET-direct
target rows (no random split, no test holdout) using the validated
configurations, and saves them as market-specific production pressure
artifacts.

Pressure models are MARKET-SPECIFIC: each market gets its own artifacts,
resolved through the same deterministic market-key mechanism the service
uses (forecasting/pressure_artifacts.py). There is deliberately no
shared/global pressure model.

Runnable from backend/demand_forecasting:

    # Pune(Pimpri) (defaults preserved)
    python _train_final_agmarknet_pressure.py

    # Lasalgaon (Nashik district)
    python _train_final_agmarknet_pressure.py --district Nashik --market Lasalgaon
"""

import argparse
import os
import sys
import time

import joblib
import lightgbm as lgb
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "."))

from forecasting.demand_pressure import build_demand_pressure
from forecasting.features import add_features
from forecasting.model_gbt import (
    GBTConfig,
    ImputationCounts,
    TrainedGBT,
    add_imputation_indicators,
    feature_columns,
    save_model,
)
from forecasting.pressure_artifacts import market_key, pressure_artifact_path
from forecasting.pressure_data import build_pressure_base

DB_PATH = "data/mandi_data.duckdb"

CONFIGS = {
    1: GBTConfig(num_leaves=31, learning_rate=0.05, min_child_samples=20,
                 reg_lambda=1, n_estimators=25, seed=42),
    3: GBTConfig(num_leaves=31, learning_rate=0.05, min_child_samples=20,
                 reg_lambda=1, n_estimators=12, seed=42),
    7: GBTConfig(num_leaves=15, learning_rate=0.03, min_child_samples=50,
                 reg_lambda=10, n_estimators=18, seed=42),
}


def parse_args(argv=None):
    p = argparse.ArgumentParser(
        description="Train market-specific Market Demand Pressure models "
                    "(AGMARKNET-direct only).")
    p.add_argument("--commodity", default="Onion")
    p.add_argument("--state", default="Maharashtra")
    p.add_argument("--district", default="Pune")
    p.add_argument("--market", default="Pune(Pimpri)")
    p.add_argument("--variety", default="All")
    p.add_argument("--grade", default="All")
    p.add_argument("--db-path", default=DB_PATH)
    p.add_argument("--data-dir", default="data",
                   help="artifact root; artifacts are written to "
                        "<data-dir>/pressure/<market-key>/")
    return p.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    series_label = (f"{args.commodity} | {args.state} | {args.district} | "
                    f"{args.market} | {args.variety} | {args.grade}")
    key = market_key(args.market)

    print("Market Demand Pressure training (AGMARKNET-direct only)")
    print(f"  selected series : {series_label}")
    print(f"  resolved market key : {key}")
    print(f"  source          : agmarknet-direct")
    print(f"  db              : {args.db_path}")

    print("Building pressure base (AGMARKNET-direct)...")
    base = build_pressure_base(
        db_path=args.db_path,
        commodity=args.commodity, state=args.state,
        district=args.district, market=args.market)
    n_base = len(base)
    print(f"  base rows: {n_base}")

    print("Building log-DPI target...")
    dpi = build_demand_pressure(base, variant="log")
    defined = dpi["target"].notna().sum()
    print(f"  defined log-DPI target rows: {defined}")

    print("Building features (include_arrivals=False, horizons=[1,3,7])...")
    feats = add_features(dpi, include_arrivals=False, horizons=[1, 3, 7])
    feats = add_imputation_indicators(feats)
    X_cols = feature_columns(feats)
    print(f"  feature-enriched rows: {len(feats)}, features: {len(X_cols)}")

    for h, cfg in CONFIGS.items():
        target_col = f"target_{h}d"
        keep = feats[target_col].notna()
        X = feats.loc[keep, X_cols].astype("float64")
        y = feats.loc[keep, target_col]
        n_train = len(X)

        out_path = pressure_artifact_path(args.data_dir, args.market, h)
        os.makedirs(os.path.dirname(out_path), exist_ok=True)

        print(f"\n--- Horizon {h}d ---")
        print(f"  training rows (defined target): {n_train}")
        print(f"  feature count: {len(X_cols)}")
        print(f"  output path: {out_path}")

        t0 = time.perf_counter()
        model = lgb.LGBMRegressor(**cfg.lgb_params())
        model.fit(X, y)
        train_time = time.perf_counter() - t0

        artifact = TrainedGBT(
            model=model,
            feature_names=list(X_cols),
            horizon=h,
            config=cfg,
            series_label=series_label,
            split_sizes={"train": n_train, "validation": 0, "test": 0},
            imputation=ImputationCounts(
                train_rows=n_train, train_imputed=int(
                    feats.loc[keep, "value_status"].eq("imputed").sum())
            ),
            train_time_sec=train_time,
            feature_importance={
                c: float(v) for c, v in
                sorted(zip(X_cols, model.feature_importances_),
                       key=lambda kv: -kv[1])
            },
        )

        save_model(artifact, out_path)
        print(f"  train time: {train_time:.2f}s")
        assert os.path.exists(out_path), f"artifact not saved: {out_path}"
        print(f"  verified: {out_path} exists")

    print(f"\nAll {args.market} pressure models trained and saved "
          f"(market key: {key}).")


if __name__ == "__main__":
    main()
