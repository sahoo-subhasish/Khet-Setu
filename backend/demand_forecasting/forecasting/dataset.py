"""Forecasting dataset builder: date grid, gap handling, value-status flags.

Flow: canonical observations -> daily grid -> configurable gap handling ->
value-status flags. The canonical raw tables are never modified.
"""

import logging
from dataclasses import dataclass
from typing import Optional, Set
import numpy as np
import pandas as pd

from .series import SeriesConfig, load_series

logger = logging.getLogger(__name__)

GAP_OBSERVED = "observed"
GAP_FILLED = "imputed"
GAP_MISSING = "missing"

SUPPORTED_TARGETS = ("modal_price", "arrival_quantity")

# NOTE: `traded_quantity` is deliberately NOT mapped to `arrival_quantity`.
# Arrival quantity is SUPPLY. Until a real traded_quantity column exists in the
# canonical data, requesting traded_quantity is rejected (see
# SeriesConfig.validate) rather than silently substituted.
TARGET_ALIASES = {
    "modal_price": "modal_price",
    "arrival_quantity": "arrival_quantity",
}


@dataclass
class GapConfig:
    """Configurable gap handling.

    short_gap_max : runs of consecutive missing days up to this length are
                    forward-filled (and flagged 'imputed').
    method        : 'ffill' or 'none' (preserve all missingness).
    """

    short_gap_max: int = 7
    method: str = "ffill"

    def validate(self) -> None:
        if self.method not in ("ffill", "none"):
            raise ValueError("method must be 'ffill' or 'none'")
        if self.short_gap_max < 1:
            raise ValueError("short_gap_max must be >= 1")


def daily_aggregate(
    raw: pd.DataFrame,
    target: str = "modal_price",
    allow_multi_source: bool = False,
) -> pd.DataFrame:
    """Collapse to one row per date (multiple rows may share a day).

    SOURCE SEPARATION: rows from *different* sources (e.g. data.gov.in and
    CEDA) are NOT silently averaged together. If any single date carries rows
    from more than one source, a ValueError is raised unless
    `allow_multi_source=True` is passed explicitly. No reconciliation formula
    is invented. To combine sources deliberately, pass allow_multi_source=True
    and inspect the `sources`/`n_sources` provenance columns.
    """
    if raw.empty:
        return raw
    if target not in TARGET_ALIASES:
        raise ValueError(
            f"Unsupported target {target!r}; supported: {SUPPORTED_TARGETS}. "
            "traded_quantity is not yet available in canonical data."
        )
    multi = raw.groupby("arrival_date")["source"].nunique()
    overlap_days = multi[multi > 1]
    if len(overlap_days) and not allow_multi_source:
        example = overlap_days.index[0]
        raise ValueError(
            f"{len(overlap_days)} date(s) have observations from multiple "
            f"sources (e.g. {example}). Refusing to silently average across "
            "sources. Set SeriesConfig.source to select one source, or pass "
            "allow_multi_source=True to aggregate deliberately."
        )
    tcol = TARGET_ALIASES.get(target, target)
    agg = raw.groupby("arrival_date").agg(
        modal_price=("modal_price", "mean"),
        min_price=("min_price", "mean"),
        max_price=("max_price", "mean"),
        arrival_quantity=("arrival_quantity", "mean"),
        modal_price_type=("modal_price_type", _combine_type),
        sources=("source", lambda s: ",".join(sorted(set(s.dropna())))),
        n_sources=("source", "nunique"),
    )
    agg = agg.reset_index()
    if "target" not in agg.columns:
        tcol = TARGET_ALIASES.get(target, "modal_price")
        agg["target"] = agg[tcol] if tcol in agg.columns else np.nan
    return agg


def _combine_type(series: pd.Series) -> str:
    """Provenance for a merged day: worst-case label wins."""
    types: Set[str] = set(series.dropna().astype(str))
    if not types:
        return "missing"
    if "reported" in types:
        return "reported"
    if "imputed" in types:
        return "imputed"
    return "missing"


def build_date_grid(agg: pd.DataFrame, target: str = "modal_price") -> pd.DataFrame:
    """Create a continuous daily grid over the observed date range.

    Adds a `value_status` column ('observed'/'missing') marking which days the
    canonical data actually covered. Does NOT fill anything yet.
    """
    if agg.empty:
        return agg
    dates = pd.date_range(agg["arrival_date"].min(), agg["arrival_date"].max(), freq="D")
    grid = pd.DataFrame({"date": dates})
    agg = agg.copy()
    agg["arrival_date"] = pd.to_datetime(agg["arrival_date"])
    grid = grid.merge(agg, left_on="date", right_on="arrival_date", how="left")
    grid = grid.drop(columns=["arrival_date"])
    if "target" not in grid.columns:
        tcol = TARGET_ALIASES.get(target, "modal_price")
        grid["target"] = grid[tcol] if tcol in grid.columns else np.nan
    grid["value_status"] = np.where(
        grid["target"].notna(), GAP_OBSERVED, GAP_MISSING
    )
    return grid


def handle_gaps(grid: pd.DataFrame, gap_cfg: GapConfig) -> pd.DataFrame:
    """Apply configurable gap handling on the daily grid.

    Short gaps (runs of <= short_gap_max consecutive missing days) may be
    forward-filled and flagged 'imputed'. Long gaps are preserved as missing
    (never fabricated). value_status flags: observed / imputed / missing.
    """
    grid = grid.copy().sort_values("date").reset_index(drop=True)
    grid["value_status"] = np.where(
        grid["target"].notna(), GAP_OBSERVED, GAP_MISSING
    )
    if gap_cfg.method != "ffill":
        return grid

    target = grid["target"]
    is_missing = target.isna()
    gap_run = _missing_run_lengths(is_missing)
    fillable = is_missing & (gap_run <= gap_cfg.short_gap_max)
    grid.loc[fillable, "target"] = target.ffill()[fillable]
    grid.loc[fillable, "value_status"] = GAP_FILLED
    return grid


def _missing_run_lengths(is_missing: pd.Series) -> pd.Series:
    """Length of the consecutive-missing run each missing day belongs to."""
    groups = (is_missing != is_missing.shift()).cumsum()
    run_len = is_missing.groupby(groups).transform("sum")
    return run_len.where(is_missing, 0)


def build_dataset(
    config: SeriesConfig,
    db_path: str = "data/mandi_data.duckdb",
    con=None,
    gap_cfg: Optional[GapConfig] = None,
) -> pd.DataFrame:
    """Build the forecasting dataset for one series (canonical -> features-ready).

    Output columns: date, target, value_status, modal_price_type,
    modal_price, arrival_quantity, sources, n_sources.
    """
    gap_cfg = gap_cfg or GapConfig()
    gap_cfg.validate()
    raw = load_series(config, db_path=db_path, con=con)
    if raw.empty:
        raise ValueError(
            f"No canonical observations for series {config.key.label()} "
            f"in range {config.start_date}..{config.end_date}"
        )
    agg = daily_aggregate(raw, target=config.target,
                          allow_multi_source=False)
    grid = build_date_grid(agg, target=config.target)
    return handle_gaps(grid, gap_cfg)


def daily_vs_weekly_summary(
    daily: pd.DataFrame,
    date_col: str = "date",
    value_col: str = "target",
) -> dict:
    """Compare daily vs weekly formulation of one sparse series.

    `daily` must be a daily-grid DataFrame (one row per calendar day, gaps
    allowed). Returns a dict of coverage statistics for both granularities.
    """
    s = daily.dropna(subset=[value_col]).copy()
    s[date_col] = pd.to_datetime(s[date_col])
    span_days = (s[date_col].max() - s[date_col].min()).days + 1
    grid_days = len(daily)
    obs_days = len(s)

    weekly = s.set_index(date_col)[value_col].resample("W")
    obs_per_week = weekly.count()
    weeks_with_obs = int((obs_per_week > 0).sum())
    total_weeks = int(obs_per_week.shape[0])

    return {
        "first_date": s[date_col].min().date(),
        "last_date": s[date_col].max().date(),
        "calendar_span_days": span_days,
        "daily_grid_days": grid_days,
        "daily_obs": obs_days,
        "daily_density_pct": round(100.0 * obs_days / grid_days, 1) if grid_days else 0.0,
        "daily_missing_pct": round(100.0 * (1 - obs_days / grid_days), 1) if grid_days else 0.0,
        "total_weeks": total_weeks,
        "weeks_with_obs": weeks_with_obs,
        "weekly_coverage_pct": round(100.0 * weeks_with_obs / total_weeks, 1) if total_weeks else 0.0,
        "median_obs_per_week": float(obs_per_week[obs_per_week > 0].median()) if weeks_with_obs else 0.0,
        "max_obs_per_week": int(obs_per_week.max()) if weeks_with_obs else 0,
    }


def format_sparsity_report(label: str, stats: dict) -> str:
    """Human-readable daily-vs-weekly comparison for one series."""
    lines = [
        f"\n--- Daily vs Weekly Sparsity: {label} ---",
        f"Range:            {stats['first_date']} .. {stats['last_date']} "
        f"({stats['calendar_span_days']} days)",
        f"DAILY:   {stats['daily_obs']} observations / {stats['daily_grid_days']} grid days "
        f"-> density {stats['daily_density_pct']}%, missing {stats['daily_missing_pct']}%",
        f"WEEKLY:  {stats['weeks_with_obs']} of {stats['total_weeks']} weeks have >=1 obs "
        f"-> coverage {stats['weekly_coverage_pct']}%",
        f"         median obs/week (active weeks): {stats['median_obs_per_week']}, "
        f"max {stats['max_obs_per_week']}",
    ]
    if stats["daily_density_pct"] < 40.0 and stats["weekly_coverage_pct"] >= 70.0:
        lines.append(
            "VERDICT: daily density is low but weekly coverage is decent — "
            "weekly forecasting is likely the better formulation for this series."
        )
    elif stats["daily_density_pct"] < 40.0:
        lines.append(
            "VERDICT: both granularities are sparse; more history needed "
            "before any model is justified."
        )
    else:
        lines.append("VERDICT: daily density acceptable; keep daily formulation.")
    return "\n".join(lines)
