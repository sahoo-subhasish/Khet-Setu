"""Recent-window price forecasting experiment for Khet-Setu.

This module is deliberately separate from production inference.

Purpose
-------
Determine whether recent training windows improve modal-price forecasting for
the AGMARKNET-direct Pune(Pimpri) Onion series.

Candidate windows:
    3 years
    5 years
    7 years

Model:
    direct per-horizon LightGBM

Horizons:
    1, 3, 7 days

Selection years:
    2023, 2024, 2025

Final untouched evaluation:
    2026

Important methodological rules
------------------------------
* AGMARKNET-direct only.
* Target is modal_price only.
* Training targets must be genuinely OBSERVED at t+h.
  Imputed future targets are never training labels.
* Features remain causal and may include lagged/imputed history available at t.
* No random shuffling.
* Hyperparameters are selected only on chronological validation data.
* 2026 targets are never used in window/model selection.
* Existing production artifacts are never modified.
"""

from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass, asdict
from typing import Any, Dict, List, Optional, Sequence, Tuple

import lightgbm as lgb
import numpy as np
import pandas as pd

from .baselines import (
    baseline_last_value,
    baseline_moving_average,
    baseline_seasonal_naive,
)
from .dataset import GapConfig, build_dataset
from .evaluation import mae, mape, rmse, smape
from .features import add_features
from .model_gbt import (
    DEFAULT_SEARCH_GRID,
    GBTConfig,
    add_imputation_indicators,
    feature_columns,
)
from .series import SeriesConfig, SeriesKey
from .window_selection import candidate_windows, slice_by_window


logger = logging.getLogger(__name__)

DEFAULT_WINDOWS = (3, 5, 7)
DEFAULT_SELECTION_YEARS = (2023, 2024, 2025)
DEFAULT_TEST_YEAR = 2026
DEFAULT_HORIZONS = (1, 3, 7)

VAL_FRAC = 0.15
MAX_ESTIMATORS = 2000
STOPPING_ROUNDS = 50
SEED = 42

# Require enough genuine future observations to make a validation/test score
# meaningful. This is a guard against selecting a window with only a handful
# of usable targets.
MIN_VALIDATION_OBS = 30
MIN_TEST_OBS = 30

SERIES_KEY = SeriesKey(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
    variety="All",
    grade="All",
)


@dataclass
class ModelFit:
    model: Any
    feature_names: List[str]
    horizon: int
    best_combo: Dict[str, Any]
    best_iteration: int
    validation_mae: float
    train_rows: int
    validation_rows: int
    train_observed_targets: int
    validation_observed_targets: int


def _dates(df: pd.DataFrame) -> pd.Series:
    return pd.to_datetime(df["date"])


def _future_observed_mask(
    feats: pd.DataFrame,
    horizon: int,
) -> pd.Series:
    """True where target(t+h) exists and is genuinely observed."""
    target_col = f"target_{horizon}d"
    future_status = feats["value_status"].shift(-horizon)
    return feats[target_col].notna() & future_status.eq("observed")


def _split_train_validation(
    data: pd.DataFrame,
    val_frac: float = VAL_FRAC,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Chronological split."""
    d = data.sort_values("date").reset_index(drop=True)

    if len(d) < 2:
        raise ValueError("not enough rows for train/validation split")

    n_val = max(1, int(len(d) * val_frac))
    if n_val >= len(d):
        n_val = len(d) - 1

    return d.iloc[:-n_val].copy(), d.iloc[-n_val:].copy()


def _filter_window(
    feats: pd.DataFrame,
    start: pd.Timestamp,
    end: pd.Timestamp,
) -> pd.DataFrame:
    d = feats.sort_values("date").reset_index(drop=True)
    dates = _dates(d)
    return d[
        (dates >= pd.Timestamp(start))
        & (dates <= pd.Timestamp(end))
    ].reset_index(drop=True)


def _fit_model(
    feats: pd.DataFrame,
    train: pd.DataFrame,
    validation: pd.DataFrame,
    horizon: int,
    seed: int = SEED,
) -> ModelFit:
    """Fit one direct-horizon LightGBM using observed future targets only."""

    data = add_imputation_indicators(feats)
    cols = feature_columns(data)

    target_col = f"target_{horizon}d"

    tr_mask = _future_observed_mask(train, horizon)
    va_mask = _future_observed_mask(validation, horizon)

    train_used = train.loc[tr_mask].copy()
    val_used = validation.loc[va_mask].copy()

    if len(train_used) < MIN_VALIDATION_OBS:
        raise ValueError(
            f"h={horizon}: insufficient observed training targets "
            f"({len(train_used)})"
        )

    if len(val_used) < MIN_VALIDATION_OBS:
        raise ValueError(
            f"h={horizon}: insufficient observed validation targets "
            f"({len(val_used)})"
        )

    X_train = train_used[cols].astype("float64")
    y_train = train_used[target_col].astype("float64")

    X_val = val_used[cols].astype("float64")
    y_val = val_used[target_col].astype("float64")

    base_params = GBTConfig(seed=seed).lgb_params()
    base_params["n_estimators"] = MAX_ESTIMATORS

    best_model = None
    best_val = float("inf")
    best_combo: Dict[str, Any] = {}
    best_iteration = MAX_ESTIMATORS

    for combo in DEFAULT_SEARCH_GRID:
        params = {**base_params, **combo}
        model = lgb.LGBMRegressor(**params)

            # Current LightGBM API.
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

        iteration = int(
            getattr(model, "best_iteration_", 0)
            or params["n_estimators"]
        )

        if score < best_val:
            best_val = float(score)
            best_model = model
            best_combo = dict(combo)
            best_iteration = iteration

    if best_model is None:
        raise RuntimeError(f"h={horizon}: no LightGBM model was selected")

    return ModelFit(
        model=best_model,
        feature_names=cols,
        horizon=horizon,
        best_combo=best_combo,
        best_iteration=best_iteration,
        validation_mae=float(best_val),
        train_rows=len(train),
        validation_rows=len(validation),
        train_observed_targets=len(train_used),
        validation_observed_targets=len(val_used),
    )


def _evaluate_model_predictions(
    actuals: np.ndarray,
    predictions: np.ndarray,
) -> Dict[str, float]:
    return {
        "mae": float(mae(actuals, predictions)),
        "rmse": float(rmse(actuals, predictions)),
        "smape": float(smape(actuals, predictions)),
        "mape": float(mape(actuals, predictions)),
    }


def _baseline_predictions(
    history: pd.Series,
    eval_indices: Sequence[int],
    horizon: int,
) -> Dict[str, np.ndarray]:
    last_value: List[float] = []
    moving_average: List[float] = []
    seasonal_naive: List[float] = []

    for i in eval_indices:
        hist = history.iloc[: i + 1]

        last_value.append(
            baseline_last_value(hist, horizon)
        )
        moving_average.append(
            baseline_moving_average(hist, 7, horizon)
        )
        seasonal_naive.append(
            baseline_seasonal_naive(hist, horizon, 7)
        )

    return {
        "last_value": np.asarray(last_value, dtype=float),
        "moving_average": np.asarray(moving_average, dtype=float),
        "seasonal_naive": np.asarray(seasonal_naive, dtype=float),
    }


def evaluate_candidate_on_year(
    feats: pd.DataFrame,
    window_years: int,
    evaluation_year: int,
    horizon: int,
) -> Dict[str, Any]:
    """Train/tune on a recent window and evaluate on one future year.

    The evaluation year is never used for training or hyperparameter selection.
    """

    origin_end = pd.Timestamp(f"{evaluation_year - 1}-12-31")

    windows = candidate_windows(
        origin_end,
        years=(window_years,),
    )
    win = windows[0]

    window_data = slice_by_window(feats, win)

    train, validation = _split_train_validation(
        window_data,
        val_frac=VAL_FRAC,
    )

    fit = _fit_model(
        feats,
        train,
        validation,
        horizon,
    )

    dates = _dates(feats)
    in_test = (
        (dates >= pd.Timestamp(f"{evaluation_year}-01-01"))
        & (dates <= pd.Timestamp(f"{evaluation_year}-12-31"))
    )

    strict_eval = _future_observed_mask(feats, horizon)

    eval_mask = in_test & strict_eval

    eval_indices = np.flatnonzero(eval_mask.to_numpy())

    if len(eval_indices) < MIN_TEST_OBS:
        raise ValueError(
            f"{evaluation_year} h={horizon} window={window_years}yr: "
            f"only {len(eval_indices)} strict observed test targets"
        )

    target_col = f"target_{horizon}d"

    actuals = feats[target_col].to_numpy(dtype=float)[eval_indices]
    predictions = fit.model.predict(
        feats.iloc[eval_indices][fit.feature_names].astype("float64")
    )

    results: Dict[str, Any] = {
        "window": f"{window_years}yr",
        "window_years": window_years,
        "evaluation_year": evaluation_year,
        "horizon": horizon,
        "window_start": str(win.start.date()),
        "window_end": str(win.end.date()),
        "train_rows": fit.train_rows,
        "validation_rows": fit.validation_rows,
        "train_observed_targets": fit.train_observed_targets,
        "validation_observed_targets": fit.validation_observed_targets,
        "test_observed_targets": len(eval_indices),
        "validation_mae": fit.validation_mae,
        "best_combo": fit.best_combo,
        "best_iteration": fit.best_iteration,
        "models": {
            "gbt_ml": _evaluate_model_predictions(
                actuals,
                np.asarray(predictions, dtype=float),
            )
        },
    }

    history = feats["target"]
    baselines = _baseline_predictions(
        history,
        eval_indices,
        horizon,
    )

    for name, pred in baselines.items():
        results["models"][name] = _evaluate_model_predictions(
            actuals,
            pred,
        )

    return results


def select_window(
    results: Sequence[Dict[str, Any]],
    horizon: int,
) -> Dict[str, Any]:
    """Select the best recent history window using 2023-2025 only."""

    rows = [
        r for r in results
        if int(r["horizon"]) == int(horizon)
        and int(r["evaluation_year"]) in DEFAULT_SELECTION_YEARS
    ]

    if not rows:
        raise ValueError(f"No selection rows for horizon {horizon}")

    by_window: Dict[str, List[float]] = {}

    for row in rows:
        w = row["window"]
        by_window.setdefault(w, []).append(
            float(row["models"]["gbt_ml"]["mae"])
        )

    summary = []

    for window, maes in by_window.items():
        arr = np.asarray(maes, dtype=float)
        summary.append({
            "window": window,
            "n_years": int(len(arr)),
            "mean_mae": float(arr.mean()),
            "median_mae": float(np.median(arr)),
            "per_year_mae": {
                str(r["evaluation_year"]): float(
                    r["models"]["gbt_ml"]["mae"]
                )
                for r in rows
                if r["window"] == window
            },
        })

    # Lowest mean, then lowest median, then more history.
    summary.sort(
        key=lambda x: (
            x["mean_mae"],
            x["median_mae"],
            -int(x["window"].replace("yr", "")),
        )
    )

    winner = summary[0]

    return {
        "horizon": horizon,
        "winner": winner["window"],
        "candidates": summary,
    }


def compare_selected_on_2026(
    feats: pd.DataFrame,
    selections: Dict[int, Dict[str, Any]],
) -> Dict[int, Dict[str, Any]]:
    """Evaluate the frozen window choice on untouched 2026."""

    out: Dict[int, Dict[str, Any]] = {}

    for horizon, selection in selections.items():
        window_name = selection["winner"]
        window_years = int(window_name.replace("yr", ""))

        row = evaluate_candidate_on_year(
            feats=feats,
            window_years=window_years,
            evaluation_year=DEFAULT_TEST_YEAR,
            horizon=horizon,
        )

        out[horizon] = row

    return out


def build_experiment(
    db_path: str,
    gap_cfg: Optional[GapConfig] = None,
) -> Dict[str, Any]:
    """Run the complete recent-window selection experiment."""

    gap_cfg = gap_cfg or GapConfig()

    config = SeriesConfig(
        key=SERIES_KEY,
        target="modal_price",
        horizons=list(DEFAULT_HORIZONS),
        source="agmarknet-direct",
    )

    base = build_dataset(
        config,
        db_path=db_path,
        gap_cfg=gap_cfg,
    )

    feature_frame = add_features(
        base,
        horizons=list(DEFAULT_HORIZONS),
        include_arrivals=True,
    )

    feature_frame = add_imputation_indicators(feature_frame)

    date_series = _dates(base)

    results: List[Dict[str, Any]] = []

    for window_years in DEFAULT_WINDOWS:
        for year in DEFAULT_SELECTION_YEARS:
            for horizon in DEFAULT_HORIZONS:
                try:
                    results.append(
                        evaluate_candidate_on_year(
                            feature_frame,
                            window_years=window_years,
                            evaluation_year=year,
                            horizon=horizon,
                        )
                    )
                except ValueError as exc:
                    logger.warning(
                        "Skipping window=%dyr year=%d h=%d: %s",
                        window_years,
                        year,
                        horizon,
                        exc,
                    )

    selections = {
        horizon: select_window(results, horizon)
        for horizon in DEFAULT_HORIZONS
    }

    final_2026 = compare_selected_on_2026(
        feature_frame,
        selections,
    )

    dataset_summary = {
        "rows": int(len(base)),
        "first_date": str(date_series.min().date()),
        "last_date": str(date_series.max().date()),
        "status_counts": {
            str(k): int(v)
            for k, v in base["value_status"].value_counts().items()
        },
        "source": "agmarknet-direct",
        "target": "modal_price",
        "series_label": SERIES_KEY.label(),
        "gap_config": {
            "short_gap_max": gap_cfg.short_gap_max,
            "method": gap_cfg.method,
        },
    }

    return {
        "series": SERIES_KEY.as_dict(),
        "source": "agmarknet-direct",
        "target": "modal_price",
        "horizons": list(DEFAULT_HORIZONS),
        "candidate_windows_years": list(DEFAULT_WINDOWS),
        "selection_years": list(DEFAULT_SELECTION_YEARS),
        "untouched_test_year": DEFAULT_TEST_YEAR,
        "validation_fraction": VAL_FRAC,
        "seed": SEED,
        "dataset": dataset_summary,
        "selection_results": selections,
        "raw_results": results,
        "untouched_2026": final_2026,
    }


def save_report(report: Dict[str, Any], path: str) -> None:
    """Save experiment results as JSON."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)

    with open(path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2, default=str)


__all__ = [
    "DEFAULT_WINDOWS",
    "DEFAULT_SELECTION_YEARS",
    "DEFAULT_TEST_YEAR",
    "DEFAULT_HORIZONS",
    "SERIES_KEY",
    "build_experiment",
    "save_report",
    "select_window",
]