"""Series identity and canonical AGMARKNET-direct series loading."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import List, Optional

import duckdb
import pandas as pd

from data_collector.market_normalization import normalize_market_name


logger = logging.getLogger(__name__)

DEFAULT_DB_PATH = "data/mandi_data.duckdb"
AGMARKNET_SOURCE = "agmarknet-direct"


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
            f"{self.commodity} | "
            f"{self.state} | "
            f"{self.district} | "
            f"{self.market} | "
            f"{self.variety} | "
            f"{self.grade}"
        )


@dataclass
class SeriesConfig:
    """Selection parameters for one AGMARKNET-direct series."""

    key: SeriesKey
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    target: str = "modal_price"
    horizons: List[int] = field(
        default_factory=lambda: [1, 3, 7]
    )
    source: str = AGMARKNET_SOURCE

    def validate(self) -> None:
        if self.source not in {
            "",
            "agmarknet",
            AGMARKNET_SOURCE,
        }:
            raise ValueError(
                "Only source='agmarknet-direct' is supported."
            )

        if self.target == "traded_quantity":
            raise ValueError(
                "Target 'traded_quantity' is not available: "
                "no real traded-quantity/offtake observation "
                "exists in the canonical data. Arrival quantity "
                "is supply, not demand."
            )

        if self.target not in {
            "modal_price",
            "arrival_quantity",
        }:
            raise ValueError(
                f"Unsupported target: {self.target!r}"
            )

        if (
            not self.horizons
            or any(
                int(h) < 1
                for h in self.horizons
            )
        ):
            raise ValueError(
                "horizons must be positive integers"
            )

        if self.target == "arrival_quantity":
            logger.warning(
                "Target is arrival_quantity: this is SUPPLY, "
                "not demand."
            )


def _resolve_stored_market(
    con: duckdb.DuckDBPyConnection,
    key: SeriesKey,
) -> Optional[str]:
    """Resolve a requested market spelling to its stored spelling.

    Example:
        requested: Pune Pimpri
        stored:    Pune(Pimpri)

    Resolution is performed only within the requested
    commodity/state/district and AGMARKNET-direct source.
    """
    requested = normalize_market_name(
        key.market
    )

    rows = con.execute(
        """
        SELECT DISTINCT market
        FROM daily_mandi_prices
        WHERE LOWER(commodity) = LOWER(?)
          AND LOWER(state) = LOWER(?)
          AND LOWER(district) = LOWER(?)
          AND LOWER(source) = LOWER(?)
        ORDER BY market
        """,
        [
            key.commodity,
            key.state,
            key.district,
            AGMARKNET_SOURCE,
        ],
    ).fetchall()

    for (stored_market,) in rows:
        if normalize_market_name(
            str(stored_market)
        ) == requested:
            return str(stored_market)

    return None


def load_series(
    config: SeriesConfig,
    db_path: str = DEFAULT_DB_PATH,
    con: Optional[
        duckdb.DuckDBPyConnection
    ] = None,
) -> pd.DataFrame:
    """Load one AGMARKNET-direct forecasting series."""
    config.validate()

    key = config.key

    owns_connection = con is None

    if owns_connection:
        con = duckdb.connect(
            db_path,
            read_only=True,
        )

    try:
        stored_market = _resolve_stored_market(
            con,
            key,
        )

        if stored_market is None:
            return pd.DataFrame()

        sql = """
            SELECT
                arrival_date,
                min_price,
                modal_price,
                max_price,
                arrival_quantity,
                price_unit,
                quantity_unit,
                modal_price_type,
                source
            FROM daily_mandi_prices
            WHERE LOWER(commodity) = LOWER(?)
              AND LOWER(state) = LOWER(?)
              AND LOWER(district) = LOWER(?)
              AND market = ?
              AND LOWER(source) = LOWER(?)
        """

        params = [
            key.commodity,
            key.state,
            key.district,
            stored_market,
            AGMARKNET_SOURCE,
        ]

        if key.variety and key.variety != "All":
            sql += " AND variety = ?"
            params.append(
                key.variety
            )

        if key.grade and key.grade != "All":
            sql += " AND grade = ?"
            params.append(
                key.grade
            )

        if config.start_date:
            sql += " AND arrival_date >= ?"
            params.append(
                config.start_date
            )

        if config.end_date:
            sql += " AND arrival_date <= ?"
            params.append(
                config.end_date
            )

        sql += """
            ORDER BY arrival_date
        """

        return con.execute(
            sql,
            params,
        ).df()

    finally:
        if owns_connection:
            con.close()