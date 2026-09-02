"""Series identity and canonical-series loading (read-only access).

SERIES IDENTITY
---------------
A forecasting series is explicitly identified by:

    (commodity, state, district, market, variety, grade)

`source` is deliberately NOT part of the series identity -- the same market
may be reported by data.gov.in (current era) and Agmarknet-CEDA (historical
era). Rows from multiple sources on the same day are NOT silently averaged: the
dataset builder refuses multi-source overlap unless a single source is
selected via `source` (or multi-source aggregation is requested explicitly).
Different commodities, markets, varieties and grades are NEVER combined.
"""

import logging
from dataclasses import dataclass, field
from typing import Optional, List
import pandas as pd

logger = logging.getLogger(__name__)

DEFAULT_DB_PATH = "data/mandi_data.duckdb"


@dataclass(frozen=True)
class SeriesKey:
    """Explicit identity of one crop-market forecasting series."""

    commodity: str
    state: str
    district: str
    market: str
    variety: str = "All"
    grade: str = "All"

    def as_dict(self) -> dict:
        return {
            "commodity": self.commodity,
            "state": self.state,
            "district": self.district,
            "market": self.market,
            "variety": self.variety,
            "grade": self.grade,
        }

    def label(self) -> str:
        return (
            f"{self.commodity} | {self.state} | {self.district} | "
            f"{self.market} | {self.variety} | {self.grade}"
        )


@dataclass
class SeriesConfig:
    """Selection parameters for building a forecasting dataset."""

    key: SeriesKey
    start_date: Optional[str] = None  # inclusive, YYYY-MM-DD
    end_date: Optional[str] = None    # inclusive
    target: str = "modal_price"       # configurable; e.g. "traded_quantity" later
    horizons: List[int] = field(default_factory=lambda: [1, 3, 7])
    source: Optional[str] = None      # optional source filter ("datagov"/"ceda"/None)

    def validate(self) -> None:
        if self.target == "traded_quantity":
            raise ValueError(
                "Target 'traded_quantity' is NOT yet available: no real "
                "traded-quantity column exists in the canonical data. It is "
                "deliberately not mapped to arrival_quantity, which is SUPPLY, "
                "not traded quantity/demand. Use 'modal_price' or, explicitly, "
                "'arrival_quantity' (supply)."
            )
        if self.target not in ("modal_price", "arrival_quantity"):
            raise ValueError(f"Unsupported target: {self.target!r}")
        if not self.horizons or any(h < 1 for h in self.horizons):
            raise ValueError("horizons must be positive integers")
        if self.target == "arrival_quantity":
            logger.warning(
                "Target is arrival_quantity: this is SUPPLY, not demand. "
                "Do not interpret these forecasts as demand."
            )


def load_series(
    config: SeriesConfig,
    db_path: str = DEFAULT_DB_PATH,
    con=None,
) -> pd.DataFrame:
    """Load one series' canonical observations (read-only).

    Returns a DataFrame with columns:
        arrival_date (date), modal_price, min_price, max_price,
        arrival_quantity, modal_price_type, source
    sorted by date. One row per (date, source); caller aggregates.
    """
    config.validate()
    k = config.key
    sql = """
        SELECT arrival_date, min_price, modal_price, max_price,
               arrival_quantity, price_unit, quantity_unit,
               modal_price_type, source
        FROM daily_mandi_prices
        WHERE commodity = ? AND state = ? AND district = ? AND market = ?
    """
    params: list = [k.commodity, k.state, k.district, k.market]
    # Variety/grade: wildcard 'All' matches everything; explicit value matches exactly.
    for col, val in (("variety", k.variety), ("grade", k.grade)):
        if val and val != "All":
            sql += f" AND {col} = ?"
            params.append(val)
    if config.source:
        sql += " AND LOWER(source) LIKE ?"
        params.append(f"%{config.source}%")
    if config.start_date:
        sql += " AND arrival_date >= ?"
        params.append(config.start_date)
    if config.end_date:
        sql += " AND arrival_date <= ?"
        params.append(config.end_date)
    sql += " ORDER BY arrival_date"

    if con is None:
        import duckdb

        con = duckdb.connect(db_path, read_only=True)
        try:
            return con.execute(sql, params).df()
        finally:
            con.close()
    return con.execute(sql, params).df()
