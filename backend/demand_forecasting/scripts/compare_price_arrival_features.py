"""
Compare AGMARKNET price forecasting with and without arrival/supply features.

This is an ANALYSIS-ONLY experiment.

It compares:

    Variant A:
        include_arrivals=True

    Variant B:
        include_arrivals=False

The following are kept identical between variants:
    - AGMARKNET-direct dataset
    - modal_price target
    - candidate/frozen windows
    - chronological train/validation split
    - LightGBM hyperparameter grid
    - random seed
    - strictly observed future targets
    - untouched 2026 evaluation
    - baseline models

Frozen windows come from the already completed price-window experiment:
    H1 -> 7 years
    H3 -> 5 years
    H7 -> 5 years

Production model artifacts are NEVER modified.

Run from:
    backend/demand_forecasting

    python scripts\\compare_price_arrival_features.py
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Dict

import numpy as np
import pandas as pd


# ---------------------------------------------------------------------------
# Make the project root importable when this file is run as a script.
# ---------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parents[1]

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


# ---------------------------------------------------------------------------
# Existing forecasting components
# ---------------------------------------------------------------------------

from forecasting.baselines import (
    baseline_last_value,
    baseline_moving_average,
    baseline_seasonal_naive,
)

from forecasting.dataset import (
    GapConfig,
    build_dataset,
)

from forecasting.evaluation import (
    mae,
    mape,
    rmse,
    smape,
)

from forecasting.features import add_features

from forecasting.model_gbt import (
    DEFAULT_SEARCH_GRID,
    GBTConfig,
    add_imputation_indicators,
    feature_columns,
)

from forecasting.series import (
    SeriesConfig,
    SeriesKey,
)


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

DB_PATH = "data/mandi_data.duckdb"

SOURCE = "agmarknet-direct"

HORIZONS = (1, 3, 7)

SELECTION_YEARS = (2023, 2024, 2025)

TEST_YEAR = 2026

VAL_FRAC = 0.15

MAX_ESTIMATORS = 2000

STOPPING_ROUNDS = 50

SEED = 42


# These are the frozen winners from the existing price-window experiment.
#
# H1 -> 7 year
# H3 -> 5 year
# H7 -> 5 year
#
# DO NOT let this experiment re-select windows, because we want the only
# changed variable to be arrival/supply features.
FROZEN_WINDOWS: Dict[int, int] = {
    1: 7,
    3: 5,
    7: 5,
}


SERIES_KEY = SeriesKey(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
    variety="All",
    grade="All",
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def future_observed_mask(
    feats: pd.DataFrame,
    horizon: int,
) -> pd.Series:
    """
    True only when the target at t+h exists AND is genuinely observed.

    This prevents imputed future prices from becoming training/evaluation
    labels.
    """

    target_col = f"target_{horizon}d"

    future_status = feats["value_status"].shift(-horizon)

    return (
        feats[target_col].notna()
        & future_status.eq("observed")
    )


def split_train_validation(
    data: pd.DataFrame,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """
    Chronological 85/15 split.
    """

    d = (
        data
        .sort_values("date")
        .reset_index(drop=True)
    )

    if len(d) < 2:
        raise ValueError(
            "Not enough rows for train/validation split."
        )

    n_val = max(1, int(len(d) * VAL_FRAC))

    if n_val >= len(d):
        n_val = len(d) - 1

    train = d.iloc[:-n_val].copy()
    validation = d.iloc[-n_val:].copy()

    return train, validation


def fit_gbt(
    train: pd.DataFrame,
    validation: pd.DataFrame,
    horizon: int,
    full_features: pd.DataFrame,
):
    """
    Train/tune the LightGBM model using the existing project search grid.

    Only strictly observed future targets are used as labels.
    """

    # Add the project's normal imputation indicators.
    feature_data = add_imputation_indicators(full_features)

    cols = feature_columns(feature_data)

    target_col = f"target_{horizon}d"

    train_mask = future_observed_mask(train, horizon)
    validation_mask = future_observed_mask(validation, horizon)

    train_used = train.loc[train_mask].copy()
    validation_used = validation.loc[validation_mask].copy()

    if len(train_used) < 30:
        raise ValueError(
            f"H{horizon}: only {len(train_used)} "
            "strictly observed training targets."
        )

    if len(validation_used) < 30:
        raise ValueError(
            f"H{horizon}: only {len(validation_used)} "
            "strictly observed validation targets."
        )

    X_train = train_used[cols].astype("float64")
    y_train = train_used[target_col].astype("float64")

    X_val = validation_used[cols].astype("float64")
    y_val = validation_used[target_col].astype("float64")

    base_params = GBTConfig(seed=SEED).lgb_params()

    base_params["n_estimators"] = MAX_ESTIMATORS

    best_model = None
    best_score = float("inf")
    best_iteration = MAX_ESTIMATORS
    best_combo = None

    import lightgbm as lgb

    for combo in DEFAULT_SEARCH_GRID:

        params = {
            **base_params,
            **combo,
        }

        model = lgb.LGBMRegressor(**params)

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

        prediction = model.predict(X_val)

        score = mae(
            y_val.to_numpy(dtype=float),
            np.asarray(prediction, dtype=float),
        )

        iteration = int(
            getattr(model, "best_iteration_", 0)
            or params["n_estimators"]
        )

        if score < best_score:

            best_score = float(score)

            best_model = model

            best_iteration = iteration

            best_combo = dict(combo)

    if best_model is None:
        raise RuntimeError(
            f"H{horizon}: no LightGBM model selected."
        )

    return {
        "model": best_model,
        "feature_names": cols,
        "validation_mae": best_score,
        "best_iteration": best_iteration,
        "best_combo": best_combo,
        "train_rows": len(train),
        "validation_rows": len(validation),
        "train_observed_targets": len(train_used),
        "validation_observed_targets": len(validation_used),
    }


def baseline_predictions(
    history: pd.Series,
    eval_indices,
    horizon: int,
):
    """
    Generate the exact same three baselines used by the price experiment.
    """

    last_value = []

    moving_average = []

    seasonal_naive = []

    for i in eval_indices:

        hist = history.iloc[: i + 1]

        last_value.append(
            baseline_last_value(
                hist,
                horizon,
            )
        )

        moving_average.append(
            baseline_moving_average(
                hist,
                7,
                horizon,
            )
        )

        seasonal_naive.append(
            baseline_seasonal_naive(
                hist,
                horizon,
                7,
            )
        )

    return {
        "last_value": np.asarray(
            last_value,
            dtype=float,
        ),
        "moving_average": np.asarray(
            moving_average,
            dtype=float,
        ),
        "seasonal_naive": np.asarray(
            seasonal_naive,
            dtype=float,
        ),
    }


def metric_dict(
    actual,
    predicted,
):
    """
    Same evaluation metrics used elsewhere in the forecasting code.
    """

    return {
        "mae": float(
            mae(
                actual,
                predicted,
            )
        ),
        "rmse": float(
            rmse(
                actual,
                predicted,
            )
        ),
        "smape": float(
            smape(
                actual,
                predicted,
            )
        ),
        "mape": float(
            mape(
                actual,
                predicted,
            )
        ),
    }


# ---------------------------------------------------------------------------
# Dataset / features
# ---------------------------------------------------------------------------

def load_features(
    include_arrivals: bool,
) -> pd.DataFrame:
    """
    Build exactly the same canonical AGMARKNET-direct dataset used by the
    current price experiment, then toggle only the arrival feature group.
    """

    config = SeriesConfig(
        key=SERIES_KEY,
        target="modal_price",
        horizons=list(HORIZONS),
        source=SOURCE,
    )

    base = build_dataset(
        config,
        db_path=DB_PATH,
        gap_cfg=GapConfig(
            short_gap_max=7,
            method="ffill",
        ),
    )

    features = add_features(
        base,
        horizons=list(HORIZONS),
        include_arrivals=include_arrivals,
    )

    features = add_imputation_indicators(
        features
    )

    return (
        features
        .sort_values("date")
        .reset_index(drop=True)
    )


# ---------------------------------------------------------------------------
# One evaluation
# ---------------------------------------------------------------------------

def evaluate_one(
    features: pd.DataFrame,
    include_arrivals: bool,
    horizon: int,
    window_years: int,
    evaluation_year: int,
):
    """
    Train using the selected historical window and evaluate on one future
    calendar year.

    The evaluation year never enters training or validation.
    """

    dates = pd.to_datetime(features["date"])

    # ---------------------------------------------------------------
    # Historical training window
    # ---------------------------------------------------------------

    origin_end = pd.Timestamp(
        f"{evaluation_year - 1}-12-31"
    )

    origin_start = pd.Timestamp(
        f"{evaluation_year - window_years}-01-01"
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

    if len(window_data) < 100:
        raise ValueError(
            f"{'with' if include_arrivals else 'without'} arrivals "
            f"H{horizon} {evaluation_year}: "
            f"only {len(window_data)} rows in training window."
        )

    # ---------------------------------------------------------------
    # Chronological train / validation
    # ---------------------------------------------------------------

    train, validation = split_train_validation(
        window_data
    )

    # ---------------------------------------------------------------
    # Fit GBT
    # ---------------------------------------------------------------

    fit = fit_gbt(
        train=train,
        validation=validation,
        horizon=horizon,
        full_features=features,
    )

    # ---------------------------------------------------------------
    # Strict untouched test year
    # ---------------------------------------------------------------

    test_mask = (
        (dates >= pd.Timestamp(f"{evaluation_year}-01-01"))
        & (dates <= pd.Timestamp(f"{evaluation_year}-12-31"))
    )

    strict_mask = future_observed_mask(
        features,
        horizon,
    )

    evaluation_mask = (
        test_mask
        & strict_mask
    )

    evaluation_indices = np.flatnonzero(
        evaluation_mask.to_numpy()
    )

    if len(evaluation_indices) < 30:
        raise ValueError(
            f"{'with' if include_arrivals else 'without'} arrivals "
            f"H{horizon} {evaluation_year}: "
            f"only {len(evaluation_indices)} strict test targets."
        )

    target_col = f"target_{horizon}d"

    actual = (
        features[target_col]
        .to_numpy(dtype=float)[evaluation_indices]
    )

    X_test = (
        features.iloc[evaluation_indices]
        [fit["feature_names"]]
        .astype("float64")
    )

    predictions = fit["model"].predict(
        X_test
    )

    results = {
        "include_arrivals": include_arrivals,
        "horizon": horizon,
        "window_years": window_years,
        "evaluation_year": evaluation_year,
        "train_rows": fit["train_rows"],
        "validation_rows": fit["validation_rows"],
        "train_observed_targets": fit[
            "train_observed_targets"
        ],
        "validation_observed_targets": fit[
            "validation_observed_targets"
        ],
        "test_observed_targets": len(
            evaluation_indices
        ),
        "validation_mae": fit["validation_mae"],
        "best_iteration": fit["best_iteration"],
        "gbt": metric_dict(
            actual,
            np.asarray(
                predictions,
                dtype=float,
            ),
        ),
    }

    # ---------------------------------------------------------------
    # Baselines
    # ---------------------------------------------------------------

    history = features["target"]

    baselines = baseline_predictions(
        history=history,
        eval_indices=evaluation_indices,
        horizon=horizon,
    )

    for name, prediction in baselines.items():

        results[name] = metric_dict(
            actual,
            prediction,
        )

    return results


# ---------------------------------------------------------------------------
# Printing
# ---------------------------------------------------------------------------

def print_result(
    label: str,
    row: dict,
):
    """
    Print a compact readable result.
    """

    print()
    print(
        f"{label} | "
        f"H{row['horizon']} | "
        f"{row['evaluation_year']}"
    )

    print(
        f"  Window: "
        f"{row['window_years']}yr"
    )

    print(
        f"  Train observed targets: "
        f"{row['train_observed_targets']}"
    )

    print(
        f"  Validation observed targets: "
        f"{row['validation_observed_targets']}"
    )

    print(
        f"  Test observed targets: "
        f"{row['test_observed_targets']}"
    )

    print(
        f"  GBT: "
        f"{row['gbt']['mae']:.2f} MAE | "
        f"{row['gbt']['rmse']:.2f} RMSE | "
        f"{row['gbt']['smape']:.2f} sMAPE"
    )

    print(
        f"  Last: "
        f"{row['last_value']['mae']:.2f} MAE"
    )

    print(
        f"  MA7: "
        f"{row['moving_average']['mae']:.2f} MAE"
    )

    print(
        f"  Seasonal: "
        f"{row['seasonal_naive']['mae']:.2f} MAE"
    )


# ---------------------------------------------------------------------------
# Main experiment
# ---------------------------------------------------------------------------

def main():
    print()
    print("=" * 72)
    print("PRICE FORECAST ARRIVAL-FEATURE COMPARISON")
    print("=" * 72)

    print(
        f"Series: {SERIES_KEY.label()}"
    )

    print(
        f"Source: {SOURCE}"
    )

    print(
        f"Frozen windows: {FROZEN_WINDOWS}"
    )

    print(
        f"Selection years: {SELECTION_YEARS}"
    )

    print(
        f"Untouched test year: {TEST_YEAR}"
    )

    print()

    print(
        "Loading features with arrivals..."
    )

    features_with = load_features(
        include_arrivals=True
    )

    print(
        "Loading features without arrivals..."
    )

    features_without = load_features(
        include_arrivals=False
    )

    all_results = []

    # ---------------------------------------------------------------
    # Evaluate both variants.
    #
    # 2023-2025:
    #     diagnostic historical comparison
    #
    # 2026:
    #     untouched holdout
    # ---------------------------------------------------------------

    evaluation_years = (
        *SELECTION_YEARS,
        TEST_YEAR,
    )

    for horizon in HORIZONS:

        window_years = FROZEN_WINDOWS[horizon]

        for year in evaluation_years:

            print()
            print(
                f"Running H{horizon} "
                f"year={year} "
                f"window={window_years}yr..."
            )

            # -------------------------------------------------------
            # With arrivals
            # -------------------------------------------------------

            with_arrivals = evaluate_one(
                features=features_with,
                include_arrivals=True,
                horizon=horizon,
                window_years=window_years,
                evaluation_year=year,
            )

            all_results.append(
                with_arrivals
            )

            # -------------------------------------------------------
            # Without arrivals
            # -------------------------------------------------------

            without_arrivals = evaluate_one(
                features=features_without,
                include_arrivals=False,
                horizon=horizon,
                window_years=window_years,
                evaluation_year=year,
            )

            all_results.append(
                without_arrivals
            )

            print_result(
                "WITH ARRIVALS",
                with_arrivals,
            )

            print_result(
                "WITHOUT ARRIVALS",
                without_arrivals,
            )

            # -------------------------------------------------------
            # Direct comparison
            # -------------------------------------------------------

            gbt_with = with_arrivals[
                "gbt"
            ]["mae"]

            gbt_without = without_arrivals[
                "gbt"
            ]["mae"]

            if gbt_without < gbt_with:

                improvement = (
                    (gbt_with - gbt_without)
                    / gbt_with
                ) * 100.0

                print(
                    f"  -> Removing arrivals "
                    f"IMPROVES GBT by "
                    f"{improvement:.2f}% MAE"
                )

            elif gbt_without > gbt_with:

                degradation = (
                    (gbt_without - gbt_with)
                    / gbt_with
                ) * 100.0

                print(
                    f"  -> Removing arrivals "
                    f"WORSENS GBT by "
                    f"{degradation:.2f}% MAE"
                )

            else:

                print(
                    "  -> Arrival features "
                    "make no difference to MAE"
                )

    # ----------------------------------------------------------------
    # Final 2026 summary
    # ----------------------------------------------------------------

    print()
    print("=" * 72)
    print("2026 UNTOUCHED HOLDOUT SUMMARY")
    print("=" * 72)

    for horizon in HORIZONS:

        with_arrivals = next(
            r
            for r in all_results
            if r["include_arrivals"]
            and r["horizon"] == horizon
            and r["evaluation_year"] == TEST_YEAR
        )

        without_arrivals = next(
            r
            for r in all_results
            if not r["include_arrivals"]
            and r["horizon"] == horizon
            and r["evaluation_year"] == TEST_YEAR
        )

        print()
        print(
            f"H{horizon} "
            f"(window={FROZEN_WINDOWS[horizon]}yr)"
        )

        print(
            f"  GBT with arrivals:    "
            f"{with_arrivals['gbt']['mae']:.2f}"
        )

        print(
            f"  GBT without arrivals: "
            f"{without_arrivals['gbt']['mae']:.2f}"
        )

        print(
            f"  MA7 baseline:         "
            f"{with_arrivals['moving_average']['mae']:.2f}"
        )

        print(
            f"  Last Value baseline:  "
            f"{with_arrivals['last_value']['mae']:.2f}"
        )

        print(
            f"  Seasonal baseline:    "
            f"{with_arrivals['seasonal_naive']['mae']:.2f}"
        )

        delta = (
            without_arrivals["gbt"]["mae"]
            - with_arrivals["gbt"]["mae"]
        )

        if delta < 0:

            pct = (
                (-delta)
                / with_arrivals["gbt"]["mae"]
            ) * 100.0

            print(
                f"  Arrival removal effect: "
                f"+{pct:.2f}% improvement"
            )

        elif delta > 0:

            pct = (
                delta
                / with_arrivals["gbt"]["mae"]
            ) * 100.0

            print(
                f"  Arrival removal effect: "
                f"-{pct:.2f}% degradation"
            )

        else:

            print(
                "  Arrival removal effect: "
                "0.00%"
            )

    # ----------------------------------------------------------------
    # Historical average comparison, 2023-2025
    # ----------------------------------------------------------------

    print()
    print("=" * 72)
    print("2023-2025 HISTORICAL GBT COMPARISON")
    print("=" * 72)

    for horizon in HORIZONS:

        rows_with = [
            r
            for r in all_results
            if r["include_arrivals"]
            and r["horizon"] == horizon
            and r["evaluation_year"] in SELECTION_YEARS
        ]

        rows_without = [
            r
            for r in all_results
            if not r["include_arrivals"]
            and r["horizon"] == horizon
            and r["evaluation_year"] in SELECTION_YEARS
        ]

        mean_with = np.mean([
            r["gbt"]["mae"]
            for r in rows_with
        ])

        mean_without = np.mean([
            r["gbt"]["mae"]
            for r in rows_without
        ])

        print()
        print(
            f"H{horizon}:"
        )

        print(
            f"  With arrivals:    "
            f"{mean_with:.2f}"
        )

        print(
            f"  Without arrivals: "
            f"{mean_without:.2f}"
        )

        if mean_without < mean_with:

            pct = (
                (mean_with - mean_without)
                / mean_with
            ) * 100.0

            print(
                f"  Removing arrivals "
                f"improves historical MAE by "
                f"{pct:.2f}%"
            )

        elif mean_without > mean_with:

            pct = (
                (mean_without - mean_with)
                / mean_with
            ) * 100.0

            print(
                f"  Removing arrivals "
                f"worsens historical MAE by "
                f"{pct:.2f}%"
            )

        else:

            print(
                "  No historical difference."
            )

    print()
    print("=" * 72)
    print("EXPERIMENT COMPLETE")
    print("=" * 72)
    print()
    print(
        "No production model artifacts were modified."
    )
    print()


if __name__ == "__main__":
    main()