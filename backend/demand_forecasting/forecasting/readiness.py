"""Forecasting readiness assessment and benchmark-series ranking.

Readiness returns an explicit eligible/ineligible decision with reasons;
ineligible series are reported, never silently discarded.
"""

import logging
from dataclasses import dataclass, field
from typing import Dict, List, Optional
import duckdb
import pandas as pd

logger = logging.getLogger(__name__)


@dataclass
class ReadinessReport:
    key_label: str
    eligible: bool
    reasons: List[str] = field(default_factory=list)
    stats: Dict[str, object] = field(default_factory=dict)

    def __str__(self) -> str:
        verdict = "ELIGIBLE" if self.eligible else "INELIGIBLE"
        lines = [f"[{verdict}] {self.key_label}"]
        for r in self.reasons:
            lines.append(f"  - {r}")
        return "\n".join(lines)


SERIES_SUMMARY_SQL = """
    SELECT commodity, state, district, market, variety, grade,
           COUNT(*)                                                   AS n_obs,
           MIN(arrival_date)                                          AS first_date,
           MAX(arrival_date)                                          AS last_date,
           DATE_DIFF('day', MIN(arrival_date), MAX(arrival_date)) + 1 AS span_days,
           COUNT(DISTINCT arrival_date)                               AS obs_days,
           COUNT(arrival_quantity)                                    AS obs_with_qty,
           SUM(CASE WHEN modal_price_type = 'reported' OR
                     (modal_price_type IS NULL AND modal_price IS NOT NULL)
                THEN 1 ELSE 0 END)                                    AS modal_reported,
           SUM(CASE WHEN modal_price_type = 'imputed' THEN 1 ELSE 0 END) AS modal_imputed,
           SUM(CASE WHEN modal_price_type = 'missing' OR
                     (modal_price IS NULL AND (modal_price_type IS NULL OR modal_price_type = 'missing'))
                THEN 1 ELSE 0 END)                                    AS modal_missing,
           COUNT(DISTINCT variety)                                    AS n_varieties,
           COUNT(DISTINCT grade)                                      AS n_grades,
           CAST(GROUP_CONCAT(DISTINCT source) AS VARCHAR)             AS sources
    FROM daily_mandi_prices
    GROUP BY commodity, state, district, market, variety, grade
"""


def assess_series(
    row: pd.Series,
    min_obs: int = 40,
    min_span_days: int = 120,
    max_gap_pct: float = 70.0,
    max_imputed_pct: float = 20.0,
    min_modal_coverage_pct: float = 80.0,
    max_horizon: int = 7,
) -> ReadinessReport:
    """Assess one (commodity,state,district,market,variety,grade) series row."""
    label = (
        f"{row['commodity']} | {row['state']} | {row['district']} | "
        f"{row['market']} | {row['variety']} | {row['grade']}"
    )
    reasons: List[str] = []
    n_obs = int(row["n_obs"])
    span = int(row["span_days"])
    obs_days = int(row["obs_days"])
    gap_pct = 100.0 * (span - obs_days) / span if span else 100.0
    modal_cov = 100.0 * (n_obs - int(row["modal_missing"])) / n_obs if n_obs else 0.0
    imputed_pct = 100.0 * int(row["modal_imputed"]) / n_obs if n_obs else 0.0
    arrival_cov = 100.0 * int(row["obs_with_qty"]) / n_obs if n_obs else 0.0

    if n_obs < min_obs:
        reasons.append(f"only {n_obs} observations (< {min_obs})")
    if span < min_span_days:
        reasons.append(f"calendar span {span}d < {min_span_days}d")
    if span < max_horizon * 3:
        reasons.append(f"history too short for horizon {max_horizon}d")
    if gap_pct > max_gap_pct:
        reasons.append(f"missing-day rate {gap_pct:.1f}% > {max_gap_pct}%")
    if imputed_pct > max_imputed_pct:
        reasons.append(f"imputed modal rate {imputed_pct:.1f}% > {max_imputed_pct}%")
    if modal_cov < min_modal_coverage_pct:
        reasons.append(f"modal coverage {modal_cov:.1f}% < {min_modal_coverage_pct}%")

    eligible = not reasons
    return ReadinessReport(
        key_label=label,
        eligible=eligible,
        reasons=reasons or ["meets all thresholds"],
        stats={
            "n_obs": n_obs,
            "first_date": str(row["first_date"]),
            "last_date": str(row["last_date"]),
            "span_days": span,
            "obs_days": obs_days,
            "gap_pct": round(gap_pct, 1),
            "modal_coverage_pct": round(modal_cov, 1),
            "modal_reported": int(row["modal_reported"]),
            "modal_imputed": int(row["modal_imputed"]),
            "modal_missing": int(row["modal_missing"]),
            "arrival_coverage_pct": round(arrival_cov, 1),
            "n_varieties": int(row["n_varieties"]),
            "n_grades": int(row["n_grades"]),
            "sources": row["sources"],
        },
    )


def rank_benchmark_series(
    db_path: str = "data/mandi_data.duckdb",
    min_obs: int = 20,
    top_n: int = 10,
    con=None,
) -> pd.DataFrame:
    """Rank series by data continuity (observations, span, density).

    Used to pick benchmark series; no assumptions about which are suitable.
    """
    own_con = con is None
    if own_con:
        con = duckdb.connect(db_path, read_only=True)
    try:
        df = con.execute(SERIES_SUMMARY_SQL).df()
    finally:
        if own_con:
            con.close()
    if df.empty:
        return df
    df = df[df["n_obs"] >= min_obs].copy()
    df["density"] = df["obs_days"] / df["span_days"]
    df["era_days"] = (
        (df["sources"].str.contains("CEDA", na=False)).map({True: 1, False: 0})
    )
    df = df.sort_values(
        ["n_obs", "obs_days", "density"], ascending=[False, False, False]
    ).reset_index(drop=True)
    return df.head(top_n)
