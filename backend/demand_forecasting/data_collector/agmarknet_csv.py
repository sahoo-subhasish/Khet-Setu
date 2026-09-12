"""AGMARKNET CSV normalization: raw collected CSV -> canonical daily series.

Source: data/pune_pimpri_onion_agmarknet_2010_2026.csv (dates DD/MM/YYYY).
Rules:
- dates parsed as DD/MM/YYYY; invalid dates dropped (logged), never fabricated
- numeric fields validated (invalid -> None); units checked, not converted:
  arrival = Metric Tonnes, prices = Rs/Quintal
- multiple variety rows on the same date: arrivals SUMMED; modal price is
  ARRIVAL-WEIGHTED when all contributing rows have positive arrivals, else
  the modal of the max-arrival row; min/max are row-wise min/max
- single valid row per date keeps its values verbatim
- no day is invented, interpolated, or forward-filled
- provenance: source='Agmarknet-direct', n_raw_rows per canonical row,
  variety kept when unique else 'Mixed'
"""

from __future__ import annotations

import logging
from typing import Dict, List, Optional, Tuple

import pandas as pd

from data_collector.market_normalization import normalize_market_name
from .validator import MandiDataValidator

logger = logging.getLogger(__name__)

SOURCE_NAME = "Agmarknet-direct"
TARGET_MARKET = "Pune(Pimpri)"
EXPECTED_COLUMNS = [
    "date", "market", "commodity", "variety", "arrival_qty_mt",
    "min_price_rs_quintal", "max_price_rs_quintal", "modal_price_rs_quintal",
]
CANONICAL_COLUMNS = [
    "arrival_date", "state", "district", "market", "commodity", "variety",
    "arrival_quantity", "min_price", "modal_price", "max_price",
    "price_unit", "quantity_unit", "source", "n_raw_rows",
]
PRICE_COLS = ("min_price_rs_quintal", "max_price_rs_quintal",
              "modal_price_rs_quintal")


def parse_ddmmyyyy(value) -> Optional[pd.Timestamp]:
    """Parse a DD/MM/YYYY date string; None for invalid input."""
    try:
        s = str(value).strip()
        return pd.to_datetime(s, format="%d/%m/%Y") if s else None
    except (ValueError, TypeError):
        return None


def read_raw_csv(path: str) -> pd.DataFrame:
    """Read the raw CSV, parse dates and validate numeric fields."""
    df = pd.read_csv(path, dtype=str)
    missing = [c for c in EXPECTED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"raw CSV missing columns: {missing}")
    out = df.copy()
    out["parsed_date"] = df["date"].map(parse_ddmmyyyy)
    bad = int(out["parsed_date"].isna().sum())
    if bad:
        logger.warning("%d rows with unparseable DD/MM/YYYY dates", bad)
    for col in ("arrival_qty_mt",) + PRICE_COLS:
        parsed = df[col].map(MandiDataValidator.parse_float)
        out[col] = parsed
        out[f"_invalid_{col}"] = (
            parsed.isna() & df[col].notna()
            & (df[col].astype(str).str.strip() != ""))
    return out


def canonical_daily_series(path: str, market: str = TARGET_MARKET,
                           commodity: str = "Onion",
                           state: str = "Maharashtra",
                           district: str = "Pune") -> pd.DataFrame:
    """Canonical daily series, one row per date (see module docstring)."""
    raw = read_raw_csv(path)
    if market:
        raw = raw[raw["market"].map(normalize_market_name).eq(
            normalize_market_name(market))]
    if commodity:
        raw = raw[raw["commodity"].astype(str).str.strip().str.lower()
                  .eq(commodity.lower())]
    raw = raw[raw["parsed_date"].notna()]

    rows: List[Dict] = []
    duplicate_dates: List[str] = []
    multi_variety_dates: List[str] = []
    exact_dupes_removed_total = 0
    for date, grp in raw.groupby("parsed_date"):
        # 1) deduplicate EXACT duplicate raw rows (all relevant fields
        #    identical); these are re-reported rows, NOT distinct varieties.
        field_cols = ["market", "commodity", "variety", "arrival_qty_mt"] + list(PRICE_COLS)
        before = len(grp)
        grp = grp.drop_duplicates(subset=field_cols)
        exact_dupes_removed = before - len(grp)
        if exact_dupes_removed:
            logger.info("%d exact duplicate row(s) removed on %s",
                        exact_dupes_removed, date.date())
            exact_dupes_removed_total += exact_dupes_removed

        n = len(grp)
        arrivals = grp["arrival_qty_mt"].dropna()
        pos = arrivals[arrivals > 0]
        if n == 1:
            r = grp.iloc[0]
            rec = dict(
                arrival_quantity=r["arrival_qty_mt"],
                min_price=r["min_price_rs_quintal"],
                modal_price=r["modal_price_rs_quintal"],
                max_price=r["max_price_rs_quintal"],
                variety=r["variety"], n_raw_rows=1)
        else:
            duplicate_dates.append(str(date.date()))
            varieties = sorted(set(grp["variety"].astype(str)))
            if len(set(grp["variety"].astype(str))) > 1:
                multi_variety_dates.append(str(date.date()))
            modal = None
            modal_vals = grp["modal_price_rs_quintal"]
            w = grp["arrival_qty_mt"].fillna(0)
            with_arr = (w > 0) & modal_vals.notna()
            if with_arr.all() and with_arr.any():
                modal = float((modal_vals[with_arr] * w[with_arr]).sum()
                              / w[with_arr].sum())
            elif with_arr.any():
                i = w.fillna(-1).idxmax()
                modal = float(modal_vals.loc[i])
            elif modal_vals.notna().any():
                modal = float(modal_vals.dropna().mean())
            rec = dict(
                arrival_quantity=(float(arrivals.sum())
                                  if len(arrivals) else None),
                min_price=(float(grp["min_price_rs_quintal"].min())
                           if grp["min_price_rs_quintal"].notna().any() else None),
                max_price=(float(grp["max_price_rs_quintal"].max())
                           if grp["max_price_rs_quintal"].notna().any() else None),
                modal_price=modal,
                variety=("Mixed" if len(set(grp["variety"].astype(str))) > 1
                         else grp["variety"].iloc[0]),
                n_raw_rows=n)
        rows.append({**rec,
                     "arrival_date": date.strftime("%Y-%m-%d"),
                     "state": state, "district": district,
                     "market": market, "commodity": commodity,
                     "price_unit": "Rs/Quintal",
                     "quantity_unit": "Metric Tonnes",
                     "source": SOURCE_NAME})

    canon = pd.DataFrame(rows, columns=CANONICAL_COLUMNS).sort_values(
        "arrival_date").reset_index(drop=True)
    canon.attrs["n_raw_rows"] = len(raw)
    canon.attrs["duplicate_dates"] = duplicate_dates
    canon.attrs["multi_variety_dates"] = multi_variety_dates
    canon.attrs["exact_duplicate_rows_removed"] = exact_dupes_removed_total
    return canon
