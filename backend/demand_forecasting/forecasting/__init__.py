"""Forecasting infrastructure for Khet-Setu market data.

Builds forecasting-ready datasets, causal features, temporal splits and
baseline evaluations from the canonical DuckDB data. This package NEVER
modifies the canonical raw tables and never treats arrival quantities as
demand (a true demand/offtake target can be plugged in later via the
configurable `target` column).
"""

from .series import SeriesKey, SeriesConfig, load_series
from .dataset import build_dataset, GapConfig, GAP_FILLED, GAP_MISSING, GAP_OBSERVED
from .features import add_features
from .evaluation import temporal_split, walk_forward_evaluate, mae, rmse, smape, mape
from .baselines import baseline_last_value, baseline_moving_average, baseline_seasonal_naive
from .readiness import assess_series, rank_benchmark_series

__all__ = [
    "SeriesKey", "SeriesConfig", "load_series",
    "build_dataset", "GapConfig", "GAP_FILLED", "GAP_MISSING", "GAP_OBSERVED",
    "add_features",
    "temporal_split", "walk_forward_evaluate", "mae", "rmse", "smape", "mape",
    "baseline_last_value", "baseline_moving_average", "baseline_seasonal_naive",
    "assess_series", "rank_benchmark_series",
]
