"""Empirical out-of-sample prediction intervals for the PRICE forecaster.

INTERVAL METHOD (simple, explainable, leakage-safe)
---------------------------------------------------
For each horizon h we estimate the distribution of *out-of-sample residuals*
  r = actual - prediction
over a strictly chronological backtest, then build a central empirical
interval as
  lower = point_forecast + q_lo( residuals )
  upper = point_forecast + q_hi( residuals )
where q_lo / q_hi are empirical percentiles of the residual distribution.

WHAT THE RESULTING RANGE MEANS (and what it does not mean)
----------------------------------------------------------
* It is an EMPIRICAL historical prediction range, derived from how the model
  actually erred on past, unseen periods. With q_lo/q_hi it brackets the
  central historical spread of the model's errors.
* It is NOT a guaranteed confidence interval and no Gaussian/normal
  assumption is made about the error distribution. Do not label it "90%
  confidence" unless the nominal level is explicitly documented as the
  empirical coverage rate, not a statistical guarantee.

LEAKAGE RULE (enforced structurally)
------------------------------------
* Residuals used to calibrate the interval for a forecast origin T come ONLY
  from origins t whose target at t+h is available at T (i.e. t+h <= T) --
  never from any future/target observation beyond the origin.
* The backtest trains each fold on data strictly before that fold, so a
  residual at origin t is produced by a model that never saw row t or
  anything after it.
* Interval evaluation itself is out-of-sample: calibrate on earlier folds,
  measure coverage/width on a held-out later fold.
"""

import json
import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

import lightgbm as lgb
import numpy as np
import pandas as pd

from .model_gbt import (
    DEFAULT_SEARCH_GRID, GBTConfig, add_imputation_indicators, feature_columns,
)
from .features import add_features

logger = logging.getLogger(__name__)

DEFAULT_QUANTILES = (0.10, 0.90)   # nominal central 80% empirical range
MIN_HISTORY = 7                    # mirrors evaluate_against_baselines
VAL_FRAC = 0.15                    # tail of each training block for early stop
MAX_ESTIMATORS = 2000
STOPPING_ROUNDS = 50
SEED = 42


@dataclass
class IntervalCalibration:
    horizon: int
    lo_q: float
    hi_q: float
    lo_percentile: float          # e.g. 0.10 residual quantile (actual - pred)
    hi_percentile: float          # e.g. 0.90 residual quantile
    n: int
    method: str = "empirical_oos_residual"
    interval_is_empirical: bool = True

    def apply(self, pred: float) -> Dict[str, Any]:
        """Returns lower/upper bounds around `pred` using both residual quantiles."""
        return {
            "lower_bound": round(float(pred) + float(self.lo_percentile), 2),
            "upper_bound": round(float(pred) + float(self.hi_percentile), 2),
        }

    def metadata(self) -> Dict[str, Any]:
        return {
            "horizon_days": int(self.horizon),
            "interval_method": self.method,
            "interval_quantiles": [float(self.lo_q), float(self.hi_q)],
            "interval_residual_lo_percentile": float(self.lo_percentile),
            "interval_residual_hi_percentile": float(self.hi_percentile),
            "calibration_sample_size": int(self.n),
            "interval_is_empirical": self.interval_is_empirical,
        }

    def to_dict(self) -> dict:
        return self.metadata()

    @classmethod
    def from_dict(cls, d: dict) -> "IntervalCalibration":
        return cls(
            horizon=int(d["horizon_days"]),
            lo_q=float(d["interval_quantiles"][0]),
            hi_q=float(d["interval_quantiles"][1]),
            lo_percentile=float(d["interval_residual_lo_percentile"]),
            hi_percentile=float(d["interval_residual_hi_percentile"]),
            n=int(d["calibration_sample_size"]),
            method=str(d.get("interval_method", "empirical_oos_residual")),
            interval_is_empirical=bool(
                d.get("interval_is_empirical", True)),
        )


def _fit_price_model(data: pd.DataFrame, train: pd.DataFrame,
                     validation: pd.DataFrame, horizon: int,
                     seed: int = SEED) -> Tuple[Any, List[str]]:
    """Fits one per-horizon price LightGBM with the existing tuned methodology.

    Mirrors ``model_gbt.tune_gbt``: grid search with early stopping on the
    window's validation block; selection by validation MAE; fit data only.
    """
    X_cols = feature_columns(data)
    y_tr = train[f"target_{horizon}d"]
    keep = y_tr.notna()
    X_tr, y_tr = train.loc[keep, X_cols].astype("float64"), y_tr[keep]
    y_va = validation[f"target_{horizon}d"]
    keep_va = y_va.notna()
    X_va, y_va = validation.loc[keep_va, X_cols].astype("float64"), y_va[keep_va]

    base_params = GBTConfig(seed=seed).lgb_params()
    base_params["n_estimators"] = MAX_ESTIMATORS
    best_model, best_val = None, float("inf")
    for combo in DEFAULT_SEARCH_GRID:
        params = {**base_params, **combo}
        model = lgb.LGBMRegressor(**params)
        try:
            model.fit(X_tr, y_tr, eval_X=X_va, eval_y=y_va, eval_metric="l1",
                      callbacks=[lgb.early_stopping(STOPPING_ROUNDS, verbose=False),
                                 lgb.log_evaluation(0)])
        except TypeError:
            model.fit(X_tr, y_tr, eval_set=[(X_va, y_va)], eval_metric="l1",
                      callbacks=[lgb.early_stopping(STOPPING_ROUNDS, verbose=False),
                                 lgb.log_evaluation(0)])
        v = np.mean(np.abs(y_va.to_numpy(dtype=float)
                           - model.predict(X_va)))
        if v < best_val:
            best_val, best_model = v, model
    return best_model, X_cols


def _chrono_folds(dates: pd.Series, n_folds: int) -> List[Tuple[int, int]]:
    """Contiguous, non-overlapping chronological fold boundaries (start,end).

    Guarantees order so that fold k's training data is always strictly before
    fold k's evaluation rows.
    """
    n = len(dates)
    if n_folds < 2:
        raise ValueError("n_folds must be >= 2")
    bounds = []
    for k in range(n_folds):
        start = n * k // n_folds
        end = n * (k + 1) // n_folds
        if start >= end:
            continue
        bounds.append((int(start), int(end)))
    return bounds


def price_oos_residuals(
    base: pd.DataFrame,
    horizons: Sequence[int] = (1, 3, 7),
    n_folds: int = 4,
    include_arrivals: bool = True,
    seed: int = SEED,
) -> Dict[int, np.ndarray]:
    """Strictly out-of-sample residuals for each horizon via chronological folds.

    For every evaluation row in fold k (k >= 1) the prediction comes from a
    model trained only on rows in folds 0..k-1, so the residual at origin t
    never uses information beyond t+h and never sees the eval row during fit.
    """
    if base.empty:
        raise ValueError("empty base dataset; cannot calibrate intervals")
    base = add_features(base, horizons=list(horizons),
                        include_arrivals=include_arrivals)
    feats = add_imputation_indicators(base).sort_values("date").reset_index(drop=True)
    hist_cum = feats["target"].notna().cumsum().to_numpy()
    dates = pd.to_datetime(feats["date"])
    out: Dict[int, np.ndarray] = {}
    for h in horizons:
        tcol = f"target_{h}d"
        y = feats[tcol].to_numpy(dtype=float)
        residual, n = [], 0
        bounds = _chrono_folds(dates, n_folds)
        for k in range(1, len(bounds)):           # fold k uses folds 0..k-1
            tr_end = bounds[k - 1][1]             # everything before fold k
            train_block = feats.iloc[:tr_end]
            n_val = max(1, int(len(train_block) * VAL_FRAC))
            train, validation = train_block.iloc[:-n_val], train_block.iloc[-n_val:]
            model, X_cols = _fit_price_model(feats, train, validation, h, seed=seed)
            f_start, f_end = bounds[k]
            for i in range(f_start, f_end):
                if np.isnan(y[i]):
                    continue
                if hist_cum[i] < MIN_HISTORY:
                    continue
                pred = float(model.predict(
                    feats.loc[[i], X_cols].astype("float64"))[0])
                if not np.isfinite(pred):
                    continue
                residual.append(float(y[i]) - pred)
                n += 1
        if n == 0:
            logger.warning("horizon %dd: no OOS residuals produced", h)
        out[h] = np.asarray(residual, dtype=float)
    return out


def calibrate_from_residuals(
    residuals: Dict[int, np.ndarray],
    quantiles: Tuple[float, float] = DEFAULT_QUANTILES,
) -> Dict[int, IntervalCalibration]:
    """Builds one IntervalCalibration per horizon from OOS residuals."""
    if not (0.0 <= quantiles[0] < quantiles[1] <= 1.0):
        raise ValueError("quantiles must satisfy 0 <= lo < hi <= 1")
    cals: Dict[int, IntervalCalibration] = {}
    for h, r in residuals.items():
        r = np.asarray(r, dtype=float)
        if r.size == 0:
            cals[h] = IntervalCalibration(horizon=h, lo_q=quantiles[0],
                                          hi_q=quantiles[1],
                                          lo_percentile=0.0, hi_percentile=0.0,
                                          n=0)
            continue
        lo_p = float(np.nanpercentile(r, quantiles[0] * 100.0))
        hi_p = float(np.nanpercentile(r, quantiles[1] * 100.0))
        cals[h] = IntervalCalibration(horizon=h, lo_q=quantiles[0],
                                      hi_q=quantiles[1],
                                      lo_percentile=lo_p, hi_percentile=hi_p,
                                      n=int(r.size))
    return cals


# ------------------------------------------------------------ persist/reload
def save_calibration(cals: Dict[int, IntervalCalibration], path: str) -> None:
    """Persists per-horizon calibration as a small JSON artifact."""
    import os
    payload = {
        "method": "empirical_oos_residual",
        "interval_is_empirical": True,
        "horizons": {str(h): c.metadata() for h, c in sorted(cals.items())},
    }
    d = os.path.dirname(os.path.abspath(path))
    if d:
        os.makedirs(d, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    logger.info("Saved interval calibration (%d horizons) to %s", len(cals), path)


def load_calibration(path: str) -> Dict[int, IntervalCalibration]:
    """Loads a persisted calibration artifact. Raises if missing/corrupt."""
    import os
    if not os.path.exists(path):
        raise FileNotFoundError(f"Interval calibration artifact not found: {path!r}")
    with open(path, "r", encoding="utf-8") as f:
        payload = json.load(f)
    horizons = payload.get("horizons", {})
    cals = {}
    for k, meta in horizons.items():
        cals[int(k)] = IntervalCalibration.from_dict(meta)
    return cals


def interval_quality(
    actuals: np.ndarray, preds: np.ndarray, lo: np.ndarray, hi: np.ndarray,
) -> Dict[str, float]:
    """Coverage/width statistics for a set of (actual, pred, lo, hi)."""
    a = np.asarray(actuals, dtype=float)
    p = np.asarray(preds, dtype=float)
    l = np.asarray(lo, dtype=float)
    u = np.asarray(hi, dtype=float)
    mask = np.isfinite(a) & np.isfinite(p) & np.isfinite(l) & np.isfinite(u)
    if not mask.any():
        return {"n": 0, "coverage_rate": float("nan"),
                "mean_width": float("nan"), "median_width": float("nan")}
    a, p, l, u = a[mask], p[mask], l[mask], u[mask]
    inside = (a >= l) & (a <= u)
    widths = u - l
    return {
        "n": int(len(a)),
        "coverage_rate": round(float(inside.mean()), 4),
        "mean_width": round(float(widths.mean()), 4),
        "median_width": round(float(np.median(widths)), 4),
    }


def evaluate_calibration_oos(
    base: pd.DataFrame,
    horizons: Sequence[int] = (1, 3, 7),
    n_folds: int = 4,
    include_arrivals: bool = True,
    seed: int = SEED,
    quantiles: Tuple[float, float] = DEFAULT_QUANTILES,
) -> Dict[int, Dict[str, Any]]:
    """Genuinely out-of-sample coverage/width evaluation.

    Calibrates the empirical interval on residuals from all folds EXCEPT the
    held-out last fold, then measures coverage/width on that last fold's OOS
    predictions (actual vs point_forecast + residual quantiles). The eval fold
    never contributes to its own interval, so coverage is truly out-of-sample.
    """
    base = add_features(base, horizons=list(horizons),
                        include_arrivals=include_arrivals)
    feats = add_imputation_indicators(base).sort_values("date").reset_index(drop=True)
    hist_cum = feats["target"].notna().cumsum().to_numpy()
    dates = pd.to_datetime(feats["date"])
    result: Dict[int, Dict[str, Any]] = {}
    for h in horizons:
        tcol = f"target_{h}d"
        y = feats[tcol].to_numpy(dtype=float)
        bounds = _chrono_folds(dates, n_folds)
        if len(bounds) < 2:
            continue
        cal_res: List[float] = []
        eval_pairs: List[Tuple[float, float]] = []   # (actual, pred)
        for k in range(1, len(bounds)):
            tr_end = bounds[k - 1][1]
            train_block = feats.iloc[:tr_end]
            n_val = max(1, int(len(train_block) * VAL_FRAC))
            train, validation = train_block.iloc[:-n_val], train_block.iloc[-n_val:]
            model, X_cols = _fit_price_model(feats, train, validation, h, seed=seed)
            f_start, f_end = bounds[k]
            is_eval_fold = (k == len(bounds) - 1)
            for i in range(f_start, f_end):
                if np.isnan(y[i]) or hist_cum[i] < MIN_HISTORY:
                    continue
                pred = float(model.predict(
                    feats.loc[[i], X_cols].astype("float64"))[0])
                if not np.isfinite(pred):
                    continue
                if is_eval_fold:
                    eval_pairs.append((float(y[i]), pred))
                else:
                    cal_res.append(float(y[i]) - pred)

        if not eval_pairs:
            result[h] = {"horizon": int(h), "n_eval": 0, "coverage_rate": None,
                         "mean_width": None, "median_width": None,
                         "n_calibration": int(len(cal_res))}
            continue
        cal = calibrate_from_residuals(
            {h: np.asarray(cal_res, dtype=float)}, quantiles=quantiles)[h]
        actuals = np.asarray([p[0] for p in eval_pairs])
        preds = np.asarray([p[1] for p in eval_pairs])
        lo = preds + cal.lo_percentile
        hi = preds + cal.hi_percentile
        q = interval_quality(actuals, preds, lo, hi)
        result[h] = {"horizon": int(h), "n_calibration": cal.n,
                     "n_eval": q["n"], "coverage_rate": q["coverage_rate"],
                     "mean_width": q["mean_width"],
                     "median_width": q["median_width"],
                     "nominal_quantiles": list(quantiles)}
    return result