"""Baseline forecasting models.

All baselines are causal: a forecast for t+h uses only data available at t.
No recursion / no refitting tricks -- direct forecasts from the history
available at the forecast origin.
"""

import numpy as np
import pandas as pd


def baseline_last_value(history: pd.Series, horizon: int = 1) -> float:
    """Forecast = last observed target value (naive persistence)."""
    h = history.dropna()
    if h.empty:
        return np.nan
    return float(h.iloc[-1])


def baseline_moving_average(history: pd.Series, window: int = 7, horizon: int = 1) -> float:
    """Forecast = mean of last `window` available values ending at t."""
    h = history.dropna()
    if h.empty:
        return np.nan
    return float(h.iloc[-window:].mean())


def baseline_seasonal_naive(history: pd.Series, horizon: int = 1, period: int = 7) -> float:
    """Forecast = value at t+h-period (seasonal naive).

    Requires `period` days of history; returns NaN otherwise. For h > period
    the reference day t+h-period is still <= t, so the forecast stays causal.
    """
    h = history.dropna()
    if len(h) < period or horizon > period:
        return np.nan
    idx = len(h) - period + (horizon - 1)  # position of t+h-period
    if idx < 0:
        return np.nan
    return float(h.iloc[idx])
