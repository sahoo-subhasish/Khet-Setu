"""Incremental AGMARKNET-direct monthly ingestion.

This module is the production ingestion path for verified AGMARKNET scopes.

Pipeline:

    AGMARKNET monthly API
        -> parse_month_response()
        -> select_market()
        -> daily_from_records()
        -> records_from_daily()
        -> StorageEngine.save_records()

Properties:
* AGMARKNET-direct only
* explicit AgmarknetScope
* no guessed IDs
* no fabricated dates
* no fabricated prices/arrivals
* exact duplicate raw rows removed before aggregation
* repeated monthly imports are idempotent through canonical upsert
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

import pandas as pd

from .agmarknet_scope import (
    AgmarknetScope,
    PUNE_PIMPRI_ONION,
)
from .client_agmarknet import (
    AgmarknetClient,
    parse_month_response,
    select_market,
)
from .models import MandiRecord
from .storage import StorageEngine

logger = logging.getLogger(__name__)

SOURCE = "Agmarknet-direct"


def daily_from_records(records: List[Dict[str, Any]]) -> pd.DataFrame:
    """Collapse variety-level AGMARKNET rows into one canonical row/day.

    Rules:
    * exact duplicate raw rows are removed
    * arrivals are summed
    * modal price is arrival-weighted when all contributing modal rows
      have positive arrival quantities
    * otherwise the modal price from the maximum-arrival row is used
    * if no usable arrival-weight exists, the mean of available modal prices
      is used
    * daily minimum is the minimum reported minimum price
    * daily maximum is the maximum reported maximum price
    * variety is preserved when unique, otherwise ``Mixed``
    """
    columns = [
        "arrival_date",
        "state",
        "district",
        "market",
        "commodity",
        "variety",
        "grade",
        "arrival_quantity",
        "min_price",
        "modal_price",
        "max_price",
        "price_unit",
        "quantity_unit",
        "source",
        "n_raw_rows",
    ]

    if not records:
        return pd.DataFrame(columns=columns)

    raw = pd.DataFrame(records)

    price_cols = (
        "min_price",
        "modal_price",
        "max_price",
    )

    rows: List[Dict[str, Any]] = []
    exact_dupes_removed = 0

    for date, grp in raw.groupby("arrival_date"):
        field_cols = [
            "market",
            "commodity",
            "variety",
            "grade",
            "arrival_quantity",
            *price_cols,
        ]

        before = len(grp)

        grp = grp.drop_duplicates(
            subset=field_cols,
        ).copy()

        exact_dupes_removed += before - len(grp)

        arrivals = grp["arrival_quantity"].dropna()
        modal_vals = grp["modal_price"]
        n = len(grp)

        if n == 1:
            modal = grp.iloc[0]["modal_price"]

        else:
            weights = grp["arrival_quantity"].fillna(0)

            usable = (
                (weights > 0)
                & modal_vals.notna()
            )

            if usable.all() and usable.any():
                modal = float(
                    (
                        modal_vals[usable] * weights[usable]
                    ).sum()
                    / weights[usable].sum()
                )

            elif usable.any():
                max_idx = weights.idxmax()
                modal = (
                    float(modal_vals.loc[max_idx])
                    if pd.notna(modal_vals.loc[max_idx])
                    else None
                )

            elif modal_vals.notna().any():
                modal = float(
                    modal_vals.dropna().mean()
                )

            else:
                modal = None

        variety_values = (
            grp["variety"]
            .astype(str)
            .nunique()
        )

        rows.append(
            {
                "arrival_date": pd.Timestamp(date).strftime(
                    "%Y-%m-%d"
                ),
                "state": str(
                    grp["state"].iloc[0] or ""
                ),
                "district": str(
                    grp["district"].iloc[0] or ""
                ),
                "market": str(
                    grp["market"].iloc[0] or ""
                ),
                "commodity": str(
                    grp["commodity"].iloc[0] or ""
                ),
                "variety": (
                    str(grp["variety"].iloc[0])
                    if variety_values == 1
                    else "Mixed"
                ),
                "grade": str(
                    grp["grade"].iloc[0] or "FAQ"
                ),
                "arrival_quantity": (
                    float(arrivals.sum())
                    if len(arrivals)
                    else None
                ),
                "min_price": (
                    float(grp["min_price"].min())
                    if grp["min_price"].notna().any()
                    else None
                ),
                "modal_price": modal,
                "max_price": (
                    float(grp["max_price"].max())
                    if grp["max_price"].notna().any()
                    else None
                ),
                "price_unit": str(
                    grp["price_unit"].iloc[0]
                    or "Rs/Quintal"
                ),
                "quantity_unit": str(
                    grp["quantity_unit"].iloc[0]
                    or "Metric Tonnes"
                ),
                "source": SOURCE,
                "n_raw_rows": int(n),
            }
        )

    canonical = (
        pd.DataFrame(rows)
        .sort_values("arrival_date")
        .reset_index(drop=True)
    )

    canonical.attrs[
        "exact_duplicate_rows_removed"
    ] = exact_dupes_removed

    return canonical


def records_from_daily(
    daily: pd.DataFrame,
) -> List[MandiRecord]:
    """Convert canonical daily rows into storage-ready records."""
    records: List[MandiRecord] = []

    for row in daily.to_dict("records"):
        modal_price = row["modal_price"]

        records.append(
            MandiRecord(
                arrival_date=str(row["arrival_date"]),
                state=str(row["state"]),
                district=str(row["district"]),
                market=str(row["market"]),
                commodity=str(row["commodity"]),
                variety=str(
                    row["variety"] or "Standard"
                ),
                grade=str(
                    row["grade"] or "FAQ"
                ),
                min_price=row["min_price"],
                modal_price=modal_price,
                max_price=row["max_price"],
                arrival_quantity=row["arrival_quantity"],
                price_unit=str(
                    row.get("price_unit")
                    or "Rs/Quintal"
                ),
                quantity_unit=str(
                    row.get("quantity_unit")
                    or "Metric Tonnes"
                ),
                source=SOURCE,
                modal_price_type=(
                    "reported"
                    if modal_price is not None
                    else "missing"
                ),
                raw_state=str(row["state"]),
                raw_district=str(row["district"]),
                raw_market=str(row["market"]),
                raw_commodity=str(row["commodity"]),
                raw_variety=str(
                    row["variety"] or "Standard"
                ),
            )
        )

    return records


def fetch_month_daily(
    year: int,
    month: int,
    scope: AgmarknetScope = PUNE_PIMPRI_ONION,
    client: Optional[AgmarknetClient] = None,
) -> Dict[str, Any]:
    """Fetch one AGMARKNET month and reduce it to daily market rows."""
    if not (1 <= month <= 12):
        raise ValueError(
            f"month must be 1..12, got {month}"
        )

    agmarknet = client or AgmarknetClient()

    payload = agmarknet.fetch_month(
        year,
        month,
        scope=scope,
    )

    records = parse_month_response(payload)

    market_rows = select_market(
        records,
        scope.market,
    )

    # The live nested endpoint does not provide these fields at the
    # per-record level, so fill them from the verified scope.
    for record in market_rows:
        record["state"] = (
            record.get("state")
            or scope.state
        )
        record["district"] = (
            record.get("district")
            or scope.district
        )
        record["commodity"] = (
            record.get("commodity")
            or scope.commodity
        )

    daily = daily_from_records(
        market_rows
    )

    return {
        "year": year,
        "month": month,
        "n_raw_fetched": len(records),
        "n_market": len(market_rows),
        "exact_dupes_removed": int(
            daily.attrs.get(
                "exact_duplicate_rows_removed",
                0,
            )
        ),
        "n_canonical": len(daily),
        "daily": daily,
    }


def update_month(
    year: int,
    month: int,
    scope: AgmarknetScope = PUNE_PIMPRI_ONION,
    client: Optional[AgmarknetClient] = None,
    storage: Optional[StorageEngine] = None,
    export_parquet: bool = True,
) -> Dict[str, Any]:
    """Fetch and upsert one month of AGMARKNET-direct data."""
    result = fetch_month_daily(
        year,
        month,
        scope=scope,
        client=client,
    )

    daily = result["daily"]

    if daily.empty:
        logger.info(
            "AGMARKNET %04d-%02d: no rows for %r",
            year,
            month,
            scope.market,
        )

        result["n_saved"] = 0

        return result

    engine = storage or StorageEngine()

    records = records_from_daily(
        daily
    )

    existing_count = (
        engine.count_existing_records(
            records
        )
    )

    result["n_saved"] = engine.save_records(
        records,
        export_parquet=export_parquet,
    )

    result["n_existing"] = (
        existing_count
    )

    result["n_new"] = max(
        0,
        len(records) - existing_count,
    )

    logger.info(
        "AGMARKNET %04d-%02d: saved %d canonical rows for %r",
        year,
        month,
        result["n_saved"],
        scope.market,
    )

    return result


__all__ = [
    "SOURCE",
    "daily_from_records",
    "records_from_daily",
    "fetch_month_daily",
    "update_month",
]