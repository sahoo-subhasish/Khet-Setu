"""Market Demand Pressure (PROXY target) from AGMARKNET prices + arrivals.

WHAT THIS IS
------------
An ESTIMATED / PROXY target, not an observed demand measurement. The
AGMARKNET feed provides modal prices and arrival quantities (SUPPLY). No real
demand observation (e.g. traded quantity, offtake) exists in this pipeline,
so we construct an index that captures the *pressure* of demand relative to
supply, then explicitly label every downstream artifact with this caveat.

DEFINITION (causal, reproducible)
---------------------------------
    DPI_t = ( P_t / MA30(P)_t )  /  ( Q_t / MA30(Q)_t )

* P_t = modal price on day t;  Q_t = arrival quantity on day t.
* MA30 are TRAILING means (window ends at t, min_periods enforced) so the
  index at t uses only information available at or before t -- no leakage.
* Interpretation: prices elevated above their 30-day norm while supply is
  NOT equally elevated  =>  DPI > 1  (demand pressure high). Supply running
  above its norm relative to price strength  =>  DPI < 1.
* DPI is defined ONLY where a genuine (non-null) arrival quantity exists at
  t and both 30-day norms are estimable. Missing arrivals are never filled
  or manufactured -- those days simply have no DPI target.

CAVEATS (must be surfaced wherever this target is used)
-------------------------------------------------------
* Arrival quantities are SUPPLY, not traded quantity/demand.
* Arrival reporting is noisy and quantized (median ~1 t/day at the benchmark
  market); DPI inherits that noise.
* DPI is a ratio of ratios: scale-free, but sensitive to low-norm regimes.
"""

import logging
from dataclasses import dataclass
from typing import Optional

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

DEMAND_PRESSURE_DISCLAIMER = (
    "Market Demand Pressure is an ESTIMATED PROXY target derived from "
    "AGMARKNET modal prices and arrival quantities. Arrivals are SUPPLY, "
    "not demand; no traded-quantity/offtake observation exists. Do not treat "
    "DPI as a measured demand series."
)

PRICE_NORM_WINDOW = 30
QTY_NORM_WINDOW = 30
MIN_PERIODS = 15


def build_demand_pressure(
    base: pd.DataFrame,
    price_window: int = PRICE_NORM_WINDOW,
    qty_window: int = QTY_NORM_WINDOW,
    min_periods: int = MIN_PERIODS,
    variant: str = "ratio",
    winsorize: Optional[tuple] = None,
) -> pd.DataFrame:
    """Builds the demand-pressure proxy target frame from a base dataset.

    ``base`` must contain: date, target (modal price), value_status,
    arrival_quantity. Returns a frame with provenance columns and a target.

    PROVENANCE (explicit columns):
      price_value_status   : 'observed' (price at t + full 30-day norm window
                             observed), 'imputed' (price at t or any day in the
                             norm window was gap-filled), 'missing'.
      arrival_value_status : 'observed' or 'missing' (arrivals are never
                             imputed in this pipeline).
      dpi_value_status     : 'observed' ONLY when both inputs are observed and
                             the target is defined; 'imputed'/'derived'
                             otherwise; 'missing' when the target is undefined.
      value_status         : alias of dpi_value_status (used by the model/eval
                             pipeline and the strict-observed evaluation).
    Strict-observed evaluation therefore EXCLUDES any DPI built on an imputed
    modal price, fixing the previous misleading provenance.

    VARIANT:
      ratio -> DPI = (P/MA30P)/(Q/MA30Q)
      log   -> logDPI = log(P/MA30P) - log(Q/MA30Q)   (robust, symmetric;
              to invert exactly use exp()).
    WINSORIZE: optional (lo, hi) clip on the underlying ratio BEFORE taking
    log, to tame heavy tails when the arrival norm is tiny. Documented, not
    defaulted on; the log variant already bounds the distribution naturally.

    CAUSALITY: trailing windows only; arrivals must be real and strictly
    positive; no future data is used at any point.
    """
    if variant not in ("ratio", "log"):
        raise ValueError(f"unknown variant {variant!r}; use 'ratio' or 'log'")
    out = base.copy().sort_values("date").reset_index(drop=True)
    for col in ("date", "target", "value_status", "arrival_quantity"):
        if col not in out.columns:
            raise KeyError(f"base frame missing required column {col!r}")

    p = out["target"].astype("float64")
    q = out["arrival_quantity"].astype("float64")

    price_norm = p.rolling(price_window, min_periods=min_periods).mean()
    qty_norm = q.rolling(qty_window, min_periods=min_periods).mean()
    price_rel = p / price_norm
    qty_rel = q / qty_norm

    dpi_ratio = price_rel / qty_rel
    if winsorize is not None:
        lo, hi = float(winsorize[0]), float(winsorize[1])
        dpi_ratio = dpi_ratio.clip(lo, hi)

    # Defined only where everything needed exists; arrivals must be REAL and
    # strictly positive (so log(.) stays finite and no explosion occurs).
    valid = (
        price_rel.notna() & qty_rel.notna()
        & q.notna() & (q > 0) & (qty_norm > 0) & (p > 0) & (price_norm > 0)
    )
    target = dpi_ratio if variant == "ratio" else np.log(dpi_ratio)
    target = target.where(valid)

    # ---- provenance --------------------------------------------------------
    # price_value_status: price at t observed, and NO price in the trailing
    #   price-norm window was imputed -> 'observed'; else 'imputed'; 'missing'
    #   if the price at t itself is unavailable (only reachable pre-valid).
    price_imputed_t = out["value_status"].eq("imputed")
    imputed_in_window = (
        price_imputed_t.astype("float64")
        .rolling(price_window, min_periods=1).max().fillna(0.0)
    )
    price_status = np.where(
        p.isna(), "missing",
        np.where((price_imputed_t | imputed_in_window.eq(1.0)),
                 "imputed", "observed"),
    )
    # arrival_value_status: arrivals are never imputed, only observed/missing.
    arrival_status = np.where(q.notna(), "observed", "missing")
    # dpi_value_status: strictly observed only when BOTH inputs observed and
    # the target is defined; otherwise derived/imputed or missing.
    dpi_status = np.where(
        ~valid, "missing",
        np.where(((price_status == "observed") &
                  (arrival_status == "observed")),
                 "observed", "imputed"),
    )

    out["modal_price"] = p
    out["arrival_quantity"] = q
    out["price_norm"] = price_norm
    out["qty_norm"] = qty_norm
    out["price_relative"] = price_rel
    out["qty_relative"] = qty_rel
    out["dpi_ratio"] = dpi_ratio
    out["price_value_status"] = price_status
    out["arrival_value_status"] = arrival_status
    out["dpi_value_status"] = dpi_status
    out["value_status"] = dpi_status  # alias for the model/eval pipeline
    out["target"] = target
    n = int(target.notna().sum())
    logger.warning("%s (variant=%s, defined on %d/%d days)",
                   DEMAND_PRESSURE_DISCLAIMER, variant, n, len(out))
    return out


def demand_pressure_summary(dpi_df: pd.DataFrame) -> dict:
    """Coverage/shape diagnostics for the proxy target."""
    dpi = dpi_df["target"].dropna()
    if dpi.empty:
        return {"n_defined": 0}
    return {
        "n_defined": int(len(dpi)),
        "n_days_total": int(len(dpi_df)),
        "coverage_pct": round(100.0 * len(dpi) / len(dpi_df), 1),
        "mean": round(float(dpi.mean()), 4),
        "median": round(float(dpi.median()), 4),
        "std": round(float(dpi.std()), 4),
        "pct_above_1": round(float((dpi > 1).mean() * 100.0), 1),
        "min": round(float(dpi.min()), 4),
        "max": round(float(dpi.max()), 4),
    }
