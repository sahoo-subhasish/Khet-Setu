"""
Forecasting dataset builder: date grid, gap handling, value-status flags.

Flow:
    canonical observations
        -> daily grid
        -> configurable gap handling
        -> value-status flags

The canonical raw tables are never modified.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Optional

import numpy as np
import pandas as pd

from .series import SeriesConfig, load_series

logger = logging.getLogger(__name__)

GAP_OBSERVED = "observed"
GAP_FILLED = "imputed"
GAP_MISSING = "missing"

SUPPORTED_TARGETS = (
    "modal_price",
    "arrival_quantity",
)

# `traded_quantity` is deliberately NOT mapped to `arrival_quantity`.
# Arrival quantity is SUPPLY. Until a real traded_quantity column exists
# in canonical data, requesting traded_quantity is rejected rather than
# silently substituted.
TARGET_ALIASES = {
    "modal_price": "modal_price",
    "arrival_quantity": "arrival_quantity",
}


@dataclass
class GapConfig:
    """Configurable gap handling.

    short_gap_max:
        Runs of consecutive missing days up to this length may be
        forward-filled and flagged as ``imputed``.

    method:
        ``ffill`` or ``none``.
    """

    short_gap_max: int = 7
    method: str = "ffill"

    def validate(self) -> None:
        if self.method not in ("ffill", "none"):
            raise ValueError(
                "method must be 'ffill' or 'none'"
            )

        if self.short_gap_max < 1:
            raise ValueError(
                "short_gap_max must be >= 1"
            )


def daily_aggregate(
    raw: pd.DataFrame,
    target: str = "modal_price",
) -> pd.DataFrame:
    """Collapse AGMARKNET-direct observations to one row per calendar day.

    The aggregation rules intentionally preserve the existing semantics:

    * prices and arrivals are averaged within a calendar day;
    * modal-price provenance uses the priority:
          reported > imputed > missing;
    * all production rows must come from AGMARKNET-direct.
    """
    if raw.empty:
        return raw

    if target not in TARGET_ALIASES:
        raise ValueError(
            f"Unsupported target {target!r}; "
            f"supported: {SUPPORTED_TARGETS}. "
            "traded_quantity is not yet available in canonical data."
        )

    if "source" not in raw.columns:
        raise ValueError(
            "Forecasting data must contain a source column."
        )

    sources = (
        raw["source"]
        .dropna()
        .astype(str)
        .str.strip()
        .str.lower()
        .unique()
    )

    if any(
        source != "agmarknet-direct"
        for source in sources
    ):
        raise ValueError(
            "Forecasting dataset contains a "
            "non-AGMARKNET-direct source. "
            "Legacy sources are not permitted."
        )

    tcol = TARGET_ALIASES[target]

    frame = raw.copy()

    # Vectorized replacement for the old Python-level
    # _combine_type() groupby callback.
    #
    # Exact old precedence:
    #   reported > imputed > missing
    type_priority = (
        frame["modal_price_type"]
        .astype("string")
        .str.strip()
        .str.lower()
        .map(
            {
                "reported": 2,
                "imputed": 1,
            }
        )
        .fillna(0)
        .astype("int8")
    )

    frame["_modal_type_priority"] = type_priority

    agg = (
        frame.groupby(
            "arrival_date",
            sort=True,
        )
        .agg(
            modal_price=(
                "modal_price",
                "mean",
            ),
            min_price=(
                "min_price",
                "mean",
            ),
            max_price=(
                "max_price",
                "mean",
            ),
            arrival_quantity=(
                "arrival_quantity",
                "mean",
            ),
            modal_type_priority=(
                "_modal_type_priority",
                "max",
            ),
            n_sources=(
                "source",
                "nunique",
            ),
        )
        .reset_index()
    )

    # All accepted rows are AGMARKNET-direct, so this is a
    # constant rather than an expensive per-group lambda.
    agg["sources"] = "Agmarknet-direct"

    agg["modal_price_type"] = (
        agg["modal_type_priority"]
        .map(
            {
                2: "reported",
                1: "imputed",
                0: "missing",
            }
        )
        .fillna("missing")
    )

    agg.drop(
        columns=["modal_type_priority"],
        inplace=True,
    )

    agg["target"] = agg[tcol]

    return agg


def _combine_type(series: pd.Series) -> str:
    """Combine modal-price provenance labels.

    Kept as a public-module helper for compatibility with existing
    callers/tests. The production aggregation path no longer uses it.
    """
    types = set(
        series
        .dropna()
        .astype(str)
        .str.strip()
        .str.lower()
    )

    if not types:
        return "missing"

    if "reported" in types:
        return "reported"

    if "imputed" in types:
        return "imputed"

    return "missing"


def build_date_grid(
    agg: pd.DataFrame,
    target: str = "modal_price",
) -> pd.DataFrame:
    """Create a continuous daily grid over the observed date range.

    Adds ``value_status`` marking which days the canonical data actually
    covered. No values are filled here.
    """
    if agg.empty:
        return agg

    dates = pd.date_range(
        agg["arrival_date"].min(),
        agg["arrival_date"].max(),
        freq="D",
    )

    grid = pd.DataFrame(
        {"date": dates}
    )

    agg = agg.copy()
    agg["arrival_date"] = pd.to_datetime(
        agg["arrival_date"]
    )

    grid = grid.merge(
        agg,
        left_on="date",
        right_on="arrival_date",
        how="left",
    )

    grid = grid.drop(
        columns=["arrival_date"]
    )

    if "target" not in grid.columns:
        tcol = TARGET_ALIASES.get(
            target,
            "modal_price",
        )

        grid["target"] = (
            grid[tcol]
            if tcol in grid.columns
            else np.nan
        )

    grid["value_status"] = np.where(
        grid["target"].notna(),
        GAP_OBSERVED,
        GAP_MISSING,
    )

    return grid


def handle_gaps(
    grid: pd.DataFrame,
    gap_cfg: GapConfig,
) -> pd.DataFrame:
    """Apply configurable gap handling.

    Short gaps up to ``short_gap_max`` are forward-filled when configured.
    Long gaps remain missing.
    """
    grid = (
        grid
        .copy()
        .sort_values("date")
        .reset_index(drop=True)
    )

    grid["value_status"] = np.where(
        grid["target"].notna(),
        GAP_OBSERVED,
        GAP_MISSING,
    )

    if gap_cfg.method != "ffill":
        return grid

    target = grid["target"]
    is_missing = target.isna()

    gap_run = _missing_run_lengths(
        is_missing
    )

    fillable = (
        is_missing
        & (
            gap_run
            <= gap_cfg.short_gap_max
        )
    )

    grid.loc[
        fillable,
        "target",
    ] = target.ffill()[fillable]

    grid.loc[
        fillable,
        "value_status",
    ] = GAP_FILLED

    return grid


def _missing_run_lengths(
    is_missing: pd.Series,
) -> pd.Series:
    """Return the length of each consecutive missing run."""
    groups = (
        is_missing
        != is_missing.shift()
    ).cumsum()

    run_len = (
        is_missing
        .groupby(groups)
        .transform("sum")
    )

    return run_len.where(
        is_missing,
        0,
    )


def build_dataset(
    config: SeriesConfig,
    db_path: str = "data/mandi_data.duckdb",
    con=None,
    gap_cfg: Optional[GapConfig] = None,
) -> pd.DataFrame:
    """Build one features-ready forecasting dataset."""
    gap_cfg = gap_cfg or GapConfig()
    gap_cfg.validate()

    raw = load_series(
        config,
        db_path=db_path,
        con=con,
    )

    if raw.empty:
        raise ValueError(
            f"No canonical observations for series "
            f"{config.key.label()} "
            f"in range {config.start_date}.."
            f"{config.end_date}"
        )

    agg = daily_aggregate(
        raw,
        target=config.target,
    )

    grid = build_date_grid(
        agg,
        target=config.target,
    )

    return handle_gaps(
        grid,
        gap_cfg,
    )


def daily_vs_weekly_summary(
    daily: pd.DataFrame,
    date_col: str = "date",
    value_col: str = "target",
) -> dict:
    """Compare daily and weekly coverage for one sparse series."""
    s = (
        daily
        .dropna(subset=[value_col])
        .copy()
    )

    s[date_col] = pd.to_datetime(
        s[date_col]
    )

    span_days = (
        s[date_col].max()
        - s[date_col].min()
    ).days + 1

    grid_days = len(daily)
    obs_days = len(s)

    weekly = (
        s
        .set_index(date_col)[value_col]
        .resample("W")
    )

    obs_per_week = weekly.count()

    weeks_with_obs = int(
        (obs_per_week > 0).sum()
    )

    total_weeks = int(
        obs_per_week.shape[0]
    )

    return {
        "first_date":
            s[date_col].min().date(),

        "last_date":
            s[date_col].max().date(),

        "calendar_span_days":
            span_days,

        "daily_grid_days":
            grid_days,

        "daily_obs":
            obs_days,

        "daily_density_pct":
            round(
                100.0
                * obs_days
                / grid_days,
                1,
            )
            if grid_days
            else 0.0,

        "daily_missing_pct":
            round(
                100.0
                * (
                    1
                    - obs_days
                    / grid_days
                ),
                1,
            )
            if grid_days
            else 0.0,

        "total_weeks":
            total_weeks,

        "weeks_with_obs":
            weeks_with_obs,

        "weekly_coverage_pct":
            round(
                100.0
                * weeks_with_obs
                / total_weeks,
                1,
            )
            if total_weeks
            else 0.0,

        "median_obs_per_week":
            float(
                obs_per_week[
                    obs_per_week > 0
                ].median()
            )
            if weeks_with_obs
            else 0.0,

        "max_obs_per_week":
            int(obs_per_week.max())
            if weeks_with_obs
            else 0,
    }


def format_sparsity_report(
    label: str,
    stats: dict,
) -> str:
    """Return a human-readable sparsity report."""
    lines = [
        (
            f"\n--- Daily vs Weekly Sparsity: "
            f"{label} ---"
        ),
        (
            f"Range:            "
            f"{stats['first_date']} .. "
            f"{stats['last_date']} "
            f"({stats['calendar_span_days']} days)"
        ),
        (
            f"DAILY:   "
            f"{stats['daily_obs']} observations / "
            f"{stats['daily_grid_days']} grid days "
            f"-> density "
            f"{stats['daily_density_pct']}%, "
            f"missing "
            f"{stats['daily_missing_pct']}%"
        ),
        (
            f"WEEKLY:  "
            f"{stats['weeks_with_obs']} of "
            f"{stats['total_weeks']} weeks "
            f"have >=1 obs "
            f"-> coverage "
            f"{stats['weekly_coverage_pct']}%"
        ),
        (
            f"         median obs/week "
            f"(active weeks): "
            f"{stats['median_obs_per_week']}, "
            f"max "
            f"{stats['max_obs_per_week']}"
        ),
    ]

    if (
        stats["daily_density_pct"] < 40.0
        and stats["weekly_coverage_pct"] >= 70.0
    ):
        lines.append(
            "VERDICT: daily density is low but "
            "weekly coverage is decent — weekly "
            "forecasting is likely the better "
            "formulation for this series."
        )
    elif stats["daily_density_pct"] < 40.0:
        lines.append(
            "VERDICT: both granularities are sparse; "
            "more history needed before any model "
            "is justified."
        )
    else:
        lines.append(
            "VERDICT: daily density acceptable; "
            "keep daily formulation."
        )

    return "\n".join(lines)