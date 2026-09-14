"""AGMARKNET-direct modeling base for Market Demand Pressure.

Builds the pressure-model input from the canonical AGMARKNET-direct
series only.

Short price gaps may be handled by the existing GapConfig convention,
but arrival quantities are never filled. A missing arrival quantity
leaves DPI undefined for that day.

DISCLAIMER: Market Demand Pressure is an estimated proxy derived from
market price and arrival quantity. It is not measured buyer demand.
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
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> pd.DataFrame:
    """Build pressure base from AGMARKNET-direct data.

    Optional start_date/end_date restrict the source history before
    gap handling and pressure construction. Runtime inference normally
    leaves them unset so the service can use the full current history.
    """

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
        start_date=start_date,
        end_date=end_date,
        target="modal_price",
        horizons=[1, 3, 7],
        source="agmarknet-direct",
    )

    return build_dataset(
        cfg,
        db_path=db_path or "data/mandi_data.duckdb",
        gap_cfg=gap_cfg or GapConfig(),
    )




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
