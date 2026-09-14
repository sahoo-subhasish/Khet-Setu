"""Evaluation: metrics, chronological splits, walk-forward backtesting.

No random splitting anywhere: train -> validation -> test are contiguous
chronological blocks, and all features/forecasts at time t use only data <= t.
"""

from typing import Dict
import numpy as np
import pandas as pd
from dataclasses import dataclass
from typing import Dict

from .baselines import (
    baseline_last_value, baseline_moving_average, baseline_seasonal_naive,
)


# ---------------------------------------------------------------- metrics --
def mae(actual: np.ndarray, pred: np.ndarray) -> float:
    mask = ~(np.isnan(actual) | np.isnan(pred))
    if not mask.any():
        return float("nan")
    return float(np.mean(np.abs(actual[mask] - pred[mask])))


def rmse(actual: np.ndarray, pred: np.ndarray) -> float:
    mask = ~(np.isnan(actual) | np.isnan(pred))
    if not mask.any():
        return float("nan")
    return float(np.sqrt(np.mean((actual[mask] - pred[mask]) ** 2)))


def smape(actual: np.ndarray, pred: np.ndarray) -> float:
    mask = ~(np.isnan(actual) | np.isnan(pred))
    a, p = actual[mask], pred[mask]
    denom = (np.abs(a) + np.abs(p)) / 2.0
    ok = denom != 0
    if not ok.any():
        return float("nan")
    return float(np.mean(np.abs(a[ok] - p[ok]) / denom[ok]) * 100.0)


def mape(actual: np.ndarray, pred: np.ndarray) -> float:
    """MAPE -- only mathematically meaningful when all actuals are > 0."""
    mask = ~(np.isnan(actual) | np.isnan(pred))
    a, p = actual[mask], pred[mask]
    if not len(a) or (a <= 0).any():
        return float("nan")  # inappropriate for non-positive actuals
    return float(np.mean(np.abs((a - p) / a)) * 100.0)


# ------------------------------------------------------------------ splits --
@dataclass
class TemporalSplit:
    train: pd.DataFrame
    validation: pd.DataFrame
    test: pd.DataFrame


def temporal_split(
    df: pd.DataFrame,
    train_frac: float = 0.7,
    val_frac: float = 0.15,
) -> TemporalSplit:
    """Chronological split: earliest rows train, later validation, latest test.

    Fractions are adjustable; must satisfy 0 < train_frac, val_frac and
    train_frac + val_frac < 1.
    """
    if not (0 < train_frac < 1) or not (0 <= val_frac < 1) or train_frac + val_frac >= 1:
        raise ValueError("Require 0<train_frac<1, 0<=val_frac<1, train+val<1")
    d = df.sort_values("date").reset_index(drop=True)
    n = len(d)
    tr_end = int(n * train_frac)
    va_end = int(n * (train_frac + val_frac))
    return TemporalSplit(
        train=d.iloc[:tr_end],
        validation=d.iloc[tr_end:va_end],
        test=d.iloc[va_end:],
    )


# ----------------------------------------------------------- walk-forward --
def walk_forward_evaluate(
    df: pd.DataFrame,
    horizon: int = 1,
    baseline: str = "last_value",
    min_history: int = 7,
    start_frac: float = 0.7,
    window: int = 7,
    period: int = 7,
) -> Dict[str, float]:
    """Backtest a baseline over the test portion of the timeline.

    For each date t in the evaluation window with a valid target_{h}d, the
    baseline is computed from history[0..t] only, then compared against the
    realized target at t+h. Returns MAE/RMSE/sMAPE/MAPE.
    """
    d = df.sort_values("date").reset_index(drop=True)
    target_col = f"target_{horizon}d"
    if target_col not in d.columns:
        raise KeyError(f"missing column {target_col}")
    eval_start = int(len(d) * start_frac)
    actuals, preds = [], []
    for i in range(eval_start, len(d)):
        actual = d[target_col].iloc[i]
        if pd.isna(actual):
            continue
        history = d["target"].iloc[: i + 1]
        if len(history.dropna()) < min_history:
            continue
        if baseline == "last_value":
            pred = baseline_last_value(history, horizon)
        elif baseline == "moving_average":
            pred = baseline_moving_average(history, window, horizon)
        elif baseline == "seasonal_naive":
            pred = baseline_seasonal_naive(history, horizon, period)
        else:
            raise ValueError(f"unknown baseline {baseline!r}")
        if np.isnan(pred):
            continue
        actuals.append(float(actual))
        preds.append(pred)
    a = np.array(actuals)
    p = np.array(preds)
    return {
        "n_eval": len(a),
        "mae": mae(a, p),
        "rmse": rmse(a, p),
        "smape": smape(a, p),
        "mape": mape(a, p),
    }
