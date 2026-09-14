"""Deterministic causal price forecasting baseline."""

from __future__ import annotations

import pandas as pd


def forecast_moving_average(
    history: pd.Series,
    window: int = 3,
) -> float:
    """
    Forecast modal price using the mean of the last `window`
    available observed prices.

    This is a causal forecast: only values available at the
    forecast origin are used.
    """
    observed = history.dropna()

    if observed.empty:
        raise ValueError("No observed price history available.")

    if len(observed) < window:
        raise ValueError(
            f"Need at least {window} observed prices; "
            f"only {len(observed)} available."
        )

    return float(
        observed.iloc[-window:].mean()
    )