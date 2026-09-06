"""Merged-series dataset builder for the demand-pressure model (PROXY target).

Builds the modeling base frame from the AUDITED source merge:
  - AGMARKNET-direct preferred on every date it exists
  - CEDA only fills dates AGMARKNET lacks (2 dates; provenance kept)
  - no averaging, no interpolation, no forward-fill of long gaps

Short gaps (<= 7 days) are forward-filled via the EXISTING GapConfig
convention and flagged 'imputed' -- identical to the price pipeline -- while
arrivals are NEVER filled (their NaN simply leaves the DPI undefined, as
documented in demand_pressure.py).

DISCLAIMER: Market demand pressure is an estimated proxy derived from market
price and arrival quantity. It is NOT measured buyer demand or total market
demand.
"""

from __future__ import annotations

import logging
import duckdb
from typing import Optional

import numpy as np
import pandas as pd
from .dataset import (
    GapConfig,
    build_dataset,
    build_date_grid,
    handle_gaps,
)
from .series import SeriesConfig, SeriesKey
from .source_audit import merged_series

logger = logging.getLogger(__name__)

PRESSURE_DISCLAIMER = (
    "Market demand pressure is an estimated proxy derived from market price "
    "and arrival quantity. It is not measured buyer demand or total market "
    "demand.")

def _resolve_agmarknet_market(db_path: str, market: str) -> str:
    """Resolve a requested market name to the canonical AGMARKNET spelling."""
    requested = str(market).strip().lower()

    con = duckdb.connect(db_path, read_only=True)
    try:
        rows = con.execute("""
            SELECT DISTINCT market
            FROM daily_mandi_prices
            WHERE LOWER(source) = 'agmarknet-direct'
              AND market IS NOT NULL
        """).fetchall()
    finally:
        con.close()

    def norm(value: str) -> str:
        return (
            str(value)
            .strip()
            .lower()
            .replace("(", "")
            .replace(")", "")
            .replace(" ", "")
        )

    for (stored_market,) in rows:
        if norm(stored_market) == norm(requested):
            return stored_market

    return market

def build_pressure_base(
    db_path: Optional[str] = None,
    gap_cfg: Optional[GapConfig] = None,
    commodity: str = "Onion",
    state: str = "Maharashtra",
    district: str = "Pune",
    market: str = "Pune(Pimpri)",
) -> pd.DataFrame:
    """Build pressure base from AGMARKNET-direct data."""
    
    resolved_market = _resolve_agmarknet_market(
    db_path or "data/mandi_data.duckdb",
    market,
)
    cfg = SeriesConfig(
        key=SeriesKey(
            commodity=commodity,
            state=state,
            district=district,
            market=resolved_market,
            variety="All",
            grade="All",
        ),
        target="modal_price",
        horizons=[1, 3, 7],
        source="agmarknet-direct",
    )

    return build_dataset(
        cfg,
        db_path=db_path or "data/mandi_data.duckdb",
        gap_cfg=gap_cfg or GapConfig(),
    )


def build_merged_base(db_path: Optional[str] = None,
                      gap_cfg: Optional[GapConfig] = None,
                      commodity: str = "Onion", state: str = "Maharashtra",
                      district: str = "Pune", market: str = "Pune(Pimpri)",
                      ) -> pd.DataFrame:
    """Merged daily grid: date, target (modal price), arrival_quantity,
    value_status, source. Existing dataset.py conventions reused."""
    kw = dict(commodity=commodity, state=state, district=district,
              market=market)
    if db_path:
        kw["db_path"] = db_path
    merged = merged_series(**kw)
    agg = pd.DataFrame({
        "arrival_date": pd.to_datetime(merged["arrival_date"]),
        "modal_price": merged["modal_price"].astype("float64"),
        "min_price": merged["min_price"].astype("float64"),
        "max_price": merged["max_price"].astype("float64"),
        "arrival_quantity": merged["arrival_quantity"].astype("float64"),
        "source": merged["source"],
    })
    grid = build_date_grid(agg, target="modal_price")
    # carry source through the grid before gap handling marks rows
    grid = grid.merge(agg[["arrival_date", "source"]], how="left",
                      left_on="date", right_on="arrival_date").drop(columns=["arrival_date"])
    out = handle_gaps(grid, gap_cfg or GapConfig())
    # provenance is tracked via audit/metadata; never feed string source
    # columns into the feature pipeline (not numeric causal features).
    out = out[[c for c in out.columns if not c.startswith("source")]]
    n_before = out["target"].notna().sum()
    logger.info("merged base grid: %d days, %d price-observed, %d imputed",
                len(out), n_before, int(out["value_status"].eq("imputed").sum()))
    return out


def pressure_categories(scores: pd.Series,
                        quantiles=(1 / 3, 2 / 3)) -> dict:
    """Derive evidence-based LOW/NORMAL/HIGH thresholds from a historical
    score distribution (terciles by default). Returns {low, high} cut points;
    score <= low -> LOW, score >= high -> HIGH, else NORMAL."""
    s = pd.Series(scores).dropna()
    if s.empty:
        raise ValueError("no finite scores to derive thresholds from")
    low = float(s.quantile(quantiles[0]))
    high = float(s.quantile(quantiles[1]))
    return {"low": round(low, 6), "high": round(high, 6),
            "n": int(len(s)), "quantiles": list(quantiles)}


def categorize(scores: pd.Series, thresholds: dict) -> pd.Series:
    """Map continuous pressure scores to LOW/NORMAL/HIGH (nulls stay null)."""
    s = pd.Series(scores)
    return pd.Series(
        np.where(s.isna(), None,
                 np.where(s <= thresholds["low"], "LOW",
                          np.where(s >= thresholds["high"], "HIGH", "NORMAL"))),
        index=s.index, dtype=object)
