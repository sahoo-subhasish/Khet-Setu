from __future__ import annotations

print("Starting price rolling backtest...", flush=True)

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

print("Project path configured.", flush=True)

import numpy as np
import pandas as pd

print("NumPy/Pandas loaded.", flush=True)

import lightgbm as lgb

print("LightGBM loaded.", flush=True)

from forecasting.baselines import baseline_moving_average
from forecasting.dataset import GapConfig, build_dataset
from forecasting.evaluation import mae
from forecasting.features import add_features
from forecasting.model_gbt import (
    DEFAULT_SEARCH_GRID,
    GBTConfig,
    add_imputation_indicators,
    feature_columns,
)
from forecasting.series import SeriesConfig, SeriesKey

print("Forecasting modules loaded.", flush=True)


DB_PATH = "data/mandi_data.duckdb"

HORIZONS = (1, 3, 7)

YEARS = (2023, 2024, 2025, 2026)

VAL_FRAC = 0.15
MAX_ESTIMATORS = 2000
STOPPING_ROUNDS = 50
SEED = 42

WINDOWS = {
    1: 7,
    3: 5,
    7: 5,
}

SERIES = SeriesKey(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
    variety="All",
    grade="All",
)


def future_observed_mask(df, horizon):
    target_col = f"target_{horizon}d"

    future_status = df["value_status"].shift(-horizon)

    return (
        df[target_col].notna()
        & future_status.eq("observed")
    )


def chronological_split(df):
    df = (
        df.sort_values("date")
        .reset_index(drop=True)
    )

    n_val = max(1, int(len(df) * VAL_FRAC))

    if n_val >= len(df):
        n_val = len(df) - 1

    return (
        df.iloc[:-n_val].copy(),
        df.iloc[-n_val:].copy(),
    )


def fit_model(features, train, validation, horizon):

    target_col = f"target_{horizon}d"

    train_mask = future_observed_mask(
        train,
        horizon,
    )

    val_mask = future_observed_mask(
        validation,
        horizon,
    )

    train_used = train.loc[train_mask].copy()
    validation_used = validation.loc[val_mask].copy()

    if len(train_used) < 30:
        raise RuntimeError(
            f"H{horizon}: insufficient observed training targets: "
            f"{len(train_used)}"
        )

    if len(validation_used) < 30:
        raise RuntimeError(
            f"H{horizon}: insufficient observed validation targets: "
            f"{len(validation_used)}"
        )

    data = add_imputation_indicators(features)

    cols = feature_columns(data)

    X_train = train_used[cols].astype("float64")
    y_train = train_used[target_col].astype("float64")

    X_val = validation_used[cols].astype("float64")
    y_val = validation_used[target_col].astype("float64")

    base_params = GBTConfig(
        seed=SEED
    ).lgb_params()

    base_params["n_estimators"] = MAX_ESTIMATORS

    best_model = None
    best_score = float("inf")

    for combo in DEFAULT_SEARCH_GRID:

        params = {
            **base_params,
            **combo,
        }

        model = lgb.LGBMRegressor(
            **params
        )

        model.fit(
            X_train,
            y_train,
            eval_X=X_val,
            eval_y=y_val,
            eval_metric="l1",
            callbacks=[
                lgb.early_stopping(
                    STOPPING_ROUNDS,
                    verbose=False,
                ),
                lgb.log_evaluation(0),
            ],
        )

        pred = model.predict(X_val)

        score = mae(
            y_val.to_numpy(dtype=float),
            np.asarray(pred, dtype=float),
        )

        if score < best_score:
            best_score = float(score)
            best_model = model

    if best_model is None:
        raise RuntimeError(
            f"H{horizon}: failed to select LightGBM model."
        )

    return best_model, cols


def evaluate_year(
    features,
    horizon,
    year,
    window_years,
):

    dates = pd.to_datetime(
        features["date"]
    )

    origin_start = pd.Timestamp(
        f"{year - window_years}-01-01"
    )

    origin_end = pd.Timestamp(
        f"{year - 1}-12-31"
    )

    print(
        f"    Training window: "
        f"{origin_start.date()} -> {origin_end.date()}",
        flush=True,
    )

    window_mask = (
        (dates >= origin_start)
        & (dates <= origin_end)
    )

    window_data = (
        features.loc[window_mask]
        .sort_values("date")
        .reset_index(drop=True)
    )

    train, validation = chronological_split(
        window_data
    )

    print(
        f"    Train rows={len(train)}, "
        f"validation rows={len(validation)}",
        flush=True,
    )

    model, cols = fit_model(
        features,
        train,
        validation,
        horizon,
    )

    test_mask = (
        (dates >= pd.Timestamp(f"{year}-01-01"))
        & (dates <= pd.Timestamp(f"{year}-12-31"))
        & future_observed_mask(
            features,
            horizon,
        )
    )

    indices = np.flatnonzero(
        test_mask.to_numpy()
    )

    if len(indices) < 30:
        raise RuntimeError(
            f"H{horizon} {year}: only "
            f"{len(indices)} strict observed test targets."
        )

    target_col = f"target_{horizon}d"

    actual = (
        features.iloc[indices][target_col]
        .to_numpy(dtype=float)
    )

    prediction = model.predict(
        features.iloc[indices][cols]
        .astype("float64")
    )

    history = features["target"]

    ma7_prediction = np.asarray(
        [
            baseline_moving_average(
                history.iloc[:i + 1],
                7,
                horizon,
            )
            for i in indices
        ],
        dtype=float,
    )

    gbt_mae = float(
        mae(actual, prediction)
    )

    ma7_mae = float(
        mae(actual, ma7_prediction)
    )

    improvement = (
        (ma7_mae - gbt_mae)
        / ma7_mae
        * 100.0
    )

    winner = (
        "GBT"
        if gbt_mae < ma7_mae
        else "MA7"
    )

    print(
        f"    {year}: "
        f"GBT={gbt_mae:.2f} | "
        f"MA7={ma7_mae:.2f} | "
        f"GBT vs MA7={improvement:+.2f}% | "
        f"WINNER={winner}",
        flush=True,
    )

    return {
        "horizon": horizon,
        "year": year,
        "window": window_years,
        "n": len(indices),
        "gbt_mae": gbt_mae,
        "ma7_mae": ma7_mae,
        "improvement": improvement,
    }


def main():

    print()
    print("=" * 72)
    print("ROLLING-ORIGIN PRICE BACKTEST")
    print("=" * 72)

    print(
        f"Series: {SERIES.label()}"
    )

    print(
        "Model: LightGBM GBT WITHOUT arrival features"
    )

    print(
        f"Windows: {WINDOWS}"
    )

    print(
        f"Evaluation years: {YEARS}"
    )

    print()

    print(
        "Loading AGMARKNET dataset...",
        flush=True,
    )

    config = SeriesConfig(
        key=SERIES,
        target="modal_price",
        horizons=list(HORIZONS),
        source="agmarknet-direct",
    )

    base = build_dataset(
        config,
        db_path=DB_PATH,
        gap_cfg=GapConfig(
            short_gap_max=7,
            method="ffill",
        ),
    )

    print(
        f"Dataset loaded: {len(base)} rows",
        flush=True,
    )

    print(
        "Building price features WITHOUT arrivals...",
        flush=True,
    )

    features = add_features(
        base,
        horizons=list(HORIZONS),
        include_arrivals=False,
    )

    features = add_imputation_indicators(
        features
    )

    features = (
        features
        .sort_values("date")
        .reset_index(drop=True)
    )

    print(
        f"Features ready: {len(features)} rows",
        flush=True,
    )

    results = []

    for horizon in HORIZONS:

        print()
        print(
            f"--- H{horizon} "
            f"(window={WINDOWS[horizon]}yr) ---",
            flush=True,
        )

        for year in YEARS:

            print(
                f"  Evaluating {year}...",
                flush=True,
            )

            result = evaluate_year(
                features=features,
                horizon=horizon,
                year=year,
                window_years=WINDOWS[horizon],
            )

            results.append(result)

    results_df = pd.DataFrame(results)

    print()
    print("=" * 72)
    print("ROLLING BACKTEST SUMMARY")
    print("=" * 72)

    for horizon in HORIZONS:

        rows = results_df[
            results_df["horizon"] == horizon
        ]

        mean_gbt = rows["gbt_mae"].mean()
        mean_ma7 = rows["ma7_mae"].mean()

        wins = int(
            (
                rows["gbt_mae"]
                < rows["ma7_mae"]
            ).sum()
        )

        total = len(rows)

        improvement = (
            (mean_ma7 - mean_gbt)
            / mean_ma7
            * 100.0
        )

        print()
        print(
            f"H{horizon}:"
        )

        print(
            f"  Mean GBT MAE: "
            f"{mean_gbt:.2f}"
        )

        print(
            f"  Mean MA7 MAE: "
            f"{mean_ma7:.2f}"
        )

        print(
            f"  GBT vs MA7: "
            f"{improvement:+.2f}%"
        )

        print(
            f"  GBT wins: "
            f"{wins}/{total}"
        )

    print()
    print("=" * 72)
    print("DONE")
    print("=" * 72)


if __name__ == "__main__":
    main()