"""Causal feature engineering and future-target generation.

CAUSALITY RULE: at time t a feature may only use information available at or
before t. Lags use t-k (k>=1); rolling statistics use windows ending at t
(inclusive) with min_periods; momentum compares past values to past values.
Arrival features are only computed where actual arrival quantities exist --
they represent SUPPLY, never demand.
"""

import logging
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

PRICE_LAGS = (1, 3, 7, 14, 30)
ROLLING_SPECS = (("rolling_mean", 7), ("rolling_mean", 14), ("rolling_mean", 30),
                 ("rolling_std", 7), ("rolling_std", 30))
MOMENTUM_LAGS = (1, 7, 30)
HORIZONS = (1, 3, 7)


def add_features(
    df: pd.DataFrame,
    horizons=HORIZONS,
    include_arrivals: bool = True,
    min_history_for_lags: int = 0,
) -> pd.DataFrame:
    """Add causal features and shifted future targets to a gap-handled dataset.

    `df` must contain: date, target, value_status, arrival_quantity.
    Targets: target_{h}d = target at t+h; NaN when the horizon window crosses
    a long missing stretch (any day with value_status == 'missing' inside
    (t, t+h]) so no targets are manufactured across unfilled gaps.
    """
    out = df.copy().sort_values("date").reset_index(drop=True)
    y = out["target"]

    # --- price lags (causal: strictly past values) ---
    for lag in PRICE_LAGS:
        if len(out) >= min_history_for_lags:
            out[f"lag_{lag}"] = y.shift(lag)

    # --- rolling statistics (window ends at t; uses values <= t) ---
    for stat, win in ROLLING_SPECS:
        out[f"{stat}_{win}"] = (
            y.rolling(win, min_periods=win).mean()
            if stat == "rolling_mean"
            else y.rolling(win, min_periods=win).std(ddof=0)
        )

    # --- momentum ---
    for lag in MOMENTUM_LAGS:
        out[f"change_{lag}"] = y - y.shift(lag)
    for lag in (7, 30):
        prev = y.shift(lag)
        out[f"pct_change_{lag}"] = (y - prev) / prev

    # --- seasonality ---
    out["month"] = out["date"].dt.month
    out["day_of_week"] = out["date"].dt.dayofweek
    out["day_of_year"] = out["date"].dt.dayofyear
    out["month_sin"] = np.sin(2 * np.pi * out["month"] / 12)
    out["month_cos"] = np.cos(2 * np.pi * out["month"] / 12)
    out["dow_sin"] = np.sin(2 * np.pi * out["day_of_week"] / 7)
    out["dow_cos"] = np.cos(2 * np.pi * out["day_of_week"] / 7)

    # --- arrival features (only where actual quantities exist) ---
    if include_arrivals and "arrival_quantity" in out.columns:
        a = out["arrival_quantity"]
        has_arrivals = a.notna().any()
        out["arrival_lag_1"] = a.shift(1) if has_arrivals else np.nan
        out["arrival_lag_7"] = a.shift(7) if has_arrivals else np.nan
        out["arrival_mean_7"] = (
            a.rolling(7, min_periods=1).mean() if has_arrivals else np.nan
        )
        out["arrival_mean_30"] = (
            a.rolling(30, min_periods=1).mean() if has_arrivals else np.nan
        )
        if has_arrivals:
            out["arrival_change_7"] = a - a.shift(7)
            m30 = a.rolling(30, min_periods=1).mean()
            out["arrival_vs_mean_30"] = a - m30
        else:
            out["arrival_change_7"] = np.nan
            out["arrival_vs_mean_30"] = np.nan

    # --- future targets ---
    for h in horizons:
        out[f"target_{h}d"] = _future_target(out, h)

    return out


def _future_target(df: pd.DataFrame, h: int) -> pd.Series:
    """Target at t+h, NaN if any missing (unfilled) day lies within (t, t+h]."""
    y = df["target"]
    shifted = y.shift(-h)
    status = df["value_status"]
    # A window is valid only if every day in (t, t+h] is observed or filled
    # (i.e. not hard-missing).
    for step in range(1, h + 1):
        future_status = status.shift(-step)
        bad = future_status.isna() | (future_status == "missing")
        shifted = shifted.mask(bad)
    return shifted
