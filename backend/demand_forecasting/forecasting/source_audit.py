"""Source-overlap audit utility (ANALYSIS ONLY, no production behavior change).

Reads stored DuckDB rows for one series, separates provenance by source,
and reports overlap/agreement/coverage statistics to decide whether CEDA and
Agmarknet-direct observations can be merged into one continuous
price+arrival series. Never mutates storage; never imputes.
"""

from __future__ import annotations

from data_collector.client_ceda import _normalize_market_name



from typing import Dict, Optional

import duckdb
import pandas as pd

DEFAULT_DB = "data/mandi_data.duckdb"
PRICE_TOL_PCT = 0.01  # "exact" if |diff| <= 1% of the mean of the two values


def load_two_sources(db_path: str = DEFAULT_DB,
                     commodity: str = "Onion", state: str = "Maharashtra",
                     district: str = "Pune", market: str = "Pune(Pimpri)",
                     source_a: str = "Agmarknet-CEDA",
                     source_b: str = "Agmarknet-direct",
                     start_date: Optional[str] = None,
                     end_date: Optional[str] = None,
                     con=None) -> Dict[str, pd.DataFrame]:
    own = False
    market = _normalize_market_name(market)
    if con is None:
        con = duckdb.connect(db_path, read_only=True)
        own = True
    try:
        sql = ("SELECT arrival_date, min_price, modal_price, max_price, "
               "arrival_quantity, modal_price_type, source "
               "FROM daily_mandi_prices WHERE commodity=? AND state=? AND "
               "district=? AND LOWER(market)=? AND source IN (?, ?)")
        params = [commodity, state, district, market, source_a, source_b]
        if start_date:
            sql += " AND arrival_date >= ?"
            params.append(start_date)
        if end_date:
            sql += " AND arrival_date <= ?"
            params.append(end_date)
        sql += " ORDER BY arrival_date"
        df = con.execute(sql, params).df()
    finally:
        if own:
            con.close()
    out = {}
    for name, src in (("a", source_a), ("b", source_b)):
        d = df[df["source"] == src].drop_duplicates(
            subset=["arrival_date"]).copy()
        out[name] = d.reset_index(drop=True)
    out["all"] = df.reset_index(drop=True)
    return out


def overlap_comparison(a: pd.DataFrame, b: pd.DataFrame) -> Dict:
    """Compare the two sources on overlapping dates (no imputation)."""
    m = a.merge(b, on="arrival_date", suffixes=("_a", "_b"))
    res: Dict = {
        "n_a": len(a), "n_b": len(b), "n_overlap": len(m),
        "overlap_start": (str(m["arrival_date"].min().date())
                          if len(m) else None),
        "overlap_end": (str(m["arrival_date"].max().date())
                        if len(m) else None),
    }
    if not len(m):
        return res

    def agree(col):
        va, vb = m[f"{col}_a"], m[f"{col}_b"]
        ok = va.notna() & vb.notna()
        n = int(ok.sum())
        if not n:
            return {"n_compared": 0}
        diff = (va[ok] - vb[ok]).abs()
        rel = diff / ((va[ok].abs() + vb[ok].abs()) / 2).replace(0, pd.NA)
        exact = int((rel <= PRICE_TOL_PCT).sum())
        return {"n_compared": n, "n_exact_within_1pct": exact,
                "pct_exact": round(100.0 * exact / n, 1),
                "mean_abs_diff": round(float(diff.mean()), 3),
                "median_abs_diff": round(float(diff.median()), 3),
                "max_abs_diff": round(float(diff.max()), 3),
                "pct_abs_diff_le_5": round(
                    float((rel <= 0.05).mean() * 100), 1)}

    for col in ("modal_price", "min_price", "max_price", "arrival_quantity"):
        res[col] = agree(col)
    # the single biggest disagreements, for inspection (not resolution)
    ok = m["modal_price_a"].notna() & m["modal_price_b"].notna()
    mm = m[ok].copy()
    mm["_rel"] = (mm["modal_price_a"] - mm["modal_price_b"]).abs() / (
        (mm["modal_price_a"].abs() + mm["modal_price_b"].abs()) / 2)
    worst = mm.nlargest(5, "_rel")
    res["worst_modal_disagreements"] = [
        {"date": str(row["arrival_date"].date()),
         "ceda": float(row["modal_price_a"]),
         "agmarknet": float(row["modal_price_b"]),
         "rel_diff_pct": round(float(row["_rel"]) * 100, 1)}
        for _, row in worst.iterrows()]
    return res


def coverage_by_year(all_rows: pd.DataFrame) -> pd.DataFrame:
    """Distinct covered dates per year per source + combined union."""
    rows = []
    yrs = range(all_rows["arrival_date"].dt.year.min(),
                all_rows["arrival_date"].dt.year.max() + 1)
    for y in yrs:
        d = all_rows[all_rows["arrival_date"].dt.year == y]
        row = {"year": y}
        for src in d["source"].unique():
            sub = d[d["source"] == src]
            row[src] = int(sub["arrival_date"].nunique())
        row["union_dates"] = int(d["arrival_date"].nunique())
        days = 366 if (y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)) else 365
        row["coverage_pct"] = round(100.0 * row["union_dates"] / days, 1)
        rows.append(row)
    return pd.DataFrame(rows)


def audit_series(db_path: str = DEFAULT_DB, **kw) -> Dict:
    data = load_two_sources(db_path, **kw)
    res = {
        "a_range": (str(data["a"]["arrival_date"].min().date()),
                    str(data["a"]["arrival_date"].max().date()))
        if len(data["a"]) else None,
        "a_rows": len(data["a"]),
        "b_range": (str(data["b"]["arrival_date"].min().date()),
                    str(data["b"]["arrival_date"].max().date()))
        if len(data["b"]) else None,
        "b_rows": len(data["b"]),
    }
    res["overlap"] = overlap_comparison(data["a"], data["b"])
    lo = min(pd.Timestamp(res["a_range"][0]), pd.Timestamp(res["b_range"][0]))
    hi = max(pd.Timestamp(res["a_range"][1]), pd.Timestamp(res["b_range"][1]))
    res["candidate_train_range"] = (str(lo.date()), str(hi.date()))
    res["coverage_by_year"] = coverage_by_year(data["all"]).to_dict("records")
    return res


def merge_sources(a: pd.DataFrame, b: pd.DataFrame,
                  preferred: str = "b") -> pd.DataFrame:
    """Deterministic provenance-preserving merge rule (no averaging).

    Rule: on any date where the PREFERRED source has an observation, that row
    is used verbatim; the non-preferred source is used only to fill dates the
    preferred source lacks (a strict union, never an overwrite, never an
    interpolation). Provenance (source column) is preserved row-by-row.
    """
    pref, other = (a, b) if preferred == "a" else (b, a)
    pref_dates = set(pref["arrival_date"])
    fill = other[~other["arrival_date"].isin(pref_dates)]
    out = pd.concat([pref, fill], ignore_index=True)
    return out.sort_values("arrival_date").reset_index(drop=True)


def merged_series(db_path: str = DEFAULT_DB, **kw) -> pd.DataFrame:
    """Convenience: audit two sources and return the merged daily series."""
    data = load_two_sources(db_path, **kw)
    return merge_sources(data["a"], data["b"], preferred="b")
