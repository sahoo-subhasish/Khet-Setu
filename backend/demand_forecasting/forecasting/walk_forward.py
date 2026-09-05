"""Walk-forward / rolling-backtest evaluation for the demand-pressure system.

METHODOLOGY (strictly chronological, no leakage):
* Windows are defined by calendar-year boundaries: everything strictly before
  the test year is training/validation data; the test year is untouched.
* Within the pre-test block, the LAST ``val_frac`` fraction (chronological) is
  the validation block used ONLY for hyperparameter selection with early
  stopping -- exactly the existing ``tune_gbt`` methodology.
* Features (lags, rollings, momentum, seasonal) are causal by construction
  (``features.add_features``), so building them once over the full series and
  slicing by date is leakage-safe: every feature at date t uses data <= t.
* Models are trained per window; a model trained on window k never sees rows
  from window k's test year or any later year.
* All compared models (ratio-DPI GBT, log-DPI GBT, last_value, MA(7),
  seasonal_naive) are evaluated on IDENTICAL evaluation rows: dates t with a
  defined target at t+h in BOTH DPI variants and >= 7 days of history.
* The log-DPI model is evaluated in RATIO space (exp of its prediction) so
  every model's error is measured in the same units.
* Strict-observed subset: rows whose future DPI value at t+h was genuinely
  observed (dpi_value_status at t+h == 'observed'), never imputed.
"""

import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Sequence, Tuple

import lightgbm as lgb
import numpy as np
import pandas as pd

from .baselines import (
    baseline_last_value, baseline_moving_average, baseline_seasonal_naive,
)
from .evaluation import mae, rmse, smape
from .model_gbt import (
    DEFAULT_SEARCH_GRID, GBTConfig, add_imputation_indicators, feature_columns,
)

logger = logging.getLogger(__name__)

HORIZONS = (1, 3, 7)
VAL_FRAC = 0.15          # last 15% of the pre-test block = validation
MIN_HISTORY = 7          # mirrors evaluate_against_baselines
MAX_ESTIMATORS = 2000
STOPPING_ROUNDS = 50
SEED = 42


@dataclass(frozen=True)
class WalkForwardWindow:
    """One chronological backtest window.

    train_start/train_end bound the fitting block (train+validation);
    test_start/test_end bound the untouched evaluation block.
    """
    name: str
    train_start: str
    train_end: str      # inclusive; last day usable for fitting
    test_start: str     # inclusive
    test_end: str       # inclusive (may extend past data end; clipped)

    def as_dict(self) -> dict:
        return dict(self.__dict__)


def default_windows(test_years: Sequence[int] = (2023, 2024, 2025)) -> List[WalkForwardWindow]:
    """Window k: train through Dec 31 of (year-1), test = that calendar year."""
    return [
        WalkForwardWindow(
            name=f"{'ABC'[i]}_test_{y}",
            train_start="1900-01-01",
            train_end=f"{y - 1}-12-31",
            test_start=f"{y}-01-01",
            test_end=f"{y}-12-31",
        )
        for i, y in enumerate(test_years)
    ]


def split_window(data: pd.DataFrame, window: WalkForwardWindow,
                 val_frac: float = VAL_FRAC) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Chronological train/validation/test slice for one window.

    train = [train_start, train_end minus the last val_frac of the block],
    validation = the remaining tail of the block, test = [test_start, test_end].
    The pre-test block never overlaps the test block.
    """
    d = data.sort_values("date").reset_index(drop=True)
    dates = pd.to_datetime(d["date"])
    pre = d[(dates >= pd.Timestamp(window.train_start))
            & (dates <= pd.Timestamp(window.train_end))]
    if pre.empty:
        raise ValueError(f"window {window.name}: empty training block")
    n_val = max(1, int(len(pre) * val_frac))
    train, validation = pre.iloc[:-n_val], pre.iloc[-n_val:]
    test = d[(dates >= pd.Timestamp(window.test_start))
             & (dates <= pd.Timestamp(window.test_end))]
    return train, validation, test


def _fit_one(data: pd.DataFrame, train: pd.DataFrame, validation: pd.DataFrame,
             horizon: int) -> Tuple[Any, List[str], Dict[str, Any]]:
    """Fits one direct per-horizon LightGBM with the existing tuned methodology.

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

    base_params = GBTConfig(seed=SEED).lgb_params()
    base_params["n_estimators"] = MAX_ESTIMATORS
    best_model, best_val, best_combo = None, float("inf"), {}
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
        v = mae(y_va.to_numpy(dtype=float), model.predict(X_va))
        if v < best_val:
            best_val, best_model, best_combo = v, model, combo
    return best_model, X_cols, {"validation_mae": round(best_val, 6),
                                "best_combo": best_combo,
                                "best_iteration": int(getattr(best_model, "best_iteration_", 0) or MAX_ESTIMATORS)}


def evaluate_window(
    ratio_feats: pd.DataFrame,
    log_feats: pd.DataFrame,
    window: WalkForwardWindow,
    horizons: Sequence[int] = HORIZONS,
    val_frac: float = VAL_FRAC,
) -> List[Dict[str, Any]]:
    """Evaluates all models on one window for the requested horizons.

    Returns one result row per (horizon, model) with MAE/RMSE on the common
    evaluation rows plus the strict-observed subset.
    """
    ratio = add_imputation_indicators(ratio_feats).sort_values("date").reset_index(drop=True)
    logd = add_imputation_indicators(log_feats).sort_values("date").reset_index(drop=True)
    if len(ratio) != len(logd) or not (ratio["date"] == logd["date"]).all():
        raise ValueError("ratio/log feature frames must share the same date grid")

    train_r, val_r, test_r = split_window(ratio, window, val_frac)
    train_l, val_l, _ = split_window(logd, window, val_frac)
    dates_all = pd.to_datetime(ratio["date"])

    rows: List[Dict[str, Any]] = []
    for h in horizons:
        tcol = f"target_{h}d"
        # Common evaluation rows: defined target in BOTH variants, on the test
        # block, with >= MIN_HISTORY observed history up to t.
        valid_both = ratio[tcol].notna() & logd[tcol].notna()
        hist_ok = ratio["target"].notna().cumsum() >= MIN_HISTORY
        in_test = (dates_all >= pd.Timestamp(window.test_start)) & (
            dates_all <= pd.Timestamp(window.test_end))
        eval_idx = np.where((valid_both & hist_ok & in_test).to_numpy())[0]
        if len(eval_idx) == 0:
            logger.warning("window %s h=%d: no evaluation rows", window.name, h)
            continue
        actuals = ratio[tcol].to_numpy(dtype=float)[eval_idx]
        strict = (ratio["dpi_value_status"].shift(-h).eq("observed")
                  & valid_both).to_numpy()[eval_idx]

        # --- GBT ratio variant -------------------------------------------
        model_r, cols_r, sel_r = _fit_one(ratio, train_r, val_r, h)
        preds = {"gbt_ratio_dpi":
                 model_r.predict(ratio.loc[eval_idx, cols_r].astype("float64")).astype(float)}
        # --- GBT log variant (inverted to ratio space) --------------------
        model_l, cols_l, sel_l = _fit_one(logd, train_l, val_l, h)
        preds["gbt_log_dpi"] = np.exp(model_l.predict(
            logd.loc[eval_idx, cols_l].astype("float64")).astype(float))

        # --- baselines from the RATIO history (causal) --------------------
        history = ratio["target"]
        lv, ma7, sn = [], [], []
        for i in eval_idx:
            hist = history.iloc[: i + 1]
            lv.append(baseline_last_value(hist, h))
            ma7.append(baseline_moving_average(hist, 7, h))
            sn.append(baseline_seasonal_naive(hist, h, 7))
        preds["last_value"] = np.asarray(lv, dtype=float)
        preds["moving_average"] = np.asarray(ma7, dtype=float)
        preds["seasonal_naive"] = np.asarray(sn, dtype=float)

        common = {
            "window": window.name, "horizon": h,
            "train_start": str(pd.Timestamp(window.train_start).date()),
            "train_end": str(pd.Timestamp(window.train_end).date()),
            "test_start": str(pd.Timestamp(window.test_start).date()),
            "test_end": str(min(pd.Timestamp(window.test_end),
                                pd.Timestamp(dates_all.iloc[-1])).date()),
            "train_size": int(len(train_r)), "validation_size": int(len(val_r)),
            "test_size": int(len(test_r)), "n_eval": int(len(eval_idx)),
            "n_strict": int(strict.sum()),
        }
        for name, p in preds.items():
            sel = (sel_r if name == "gbt_ratio_dpi"
                   else sel_l if name == "gbt_log_dpi" else None)
            m_str = ({"mae": round(mae(actuals[strict], p[strict]), 6),
                      "rmse": round(rmse(actuals[strict], p[strict]), 6)}
                     if strict.any() else {"mae": None, "rmse": None})
            rows.append({**common, "model": name, "selected": sel,
                         "mae": round(mae(actuals, p), 6),
                         "rmse": round(rmse(actuals, p), 6),
                         "smape": round(smape(actuals, p), 4),
                         "strict_mae": m_str["mae"],
                         "strict_rmse": m_str["rmse"]})
        logger.info("window %s h=%d: %d eval rows (%d strict)", window.name, h,
                    len(eval_idx), int(strict.sum()))
    return rows


# ------------------------------------------------------------ aggregation --
def summarize(rows: List[Dict[str, Any]],
              reference: str = "moving_average") -> Dict[str, Any]:
    """Aggregates walk-forward result rows into summary tables."""
    df = pd.DataFrame(rows)
    if df.empty:
        return {"error": "no rows"}
    per_mh = []
    for (model, horizon), d in df.groupby(["model", "horizon"]):
        per_mh.append({
            "model": model, "horizon": int(horizon),
            "avg_mae": round(d["mae"].mean(), 6),
            "median_mae": round(d["mae"].median(), 6),
            "avg_rmse": round(d["rmse"].mean(), 6),
            "n_windows": int(d["window"].nunique()),
        })

    wins_by_horizon, vs_reference = {}, {}
    for horizon, d in df.groupby("horizon"):
        piv = d.pivot_table(index="window", columns="model", values="mae")
        if reference not in piv.columns:
            continue
        ref = piv[reference]
        wins_by_horizon[int(horizon)] = {
            m: int((piv[m] < ref).sum()) for m in piv.columns if m != reference}
        for m in piv.columns:
            if m == reference:
                continue
            imp = (ref - piv[m]) / ref * 100.0
            vs_reference[f"{int(horizon)}d|{m}"] = {
                "wins_vs_ref": int((piv[m] < ref).sum()),
                "n_windows": int(len(piv)),
                "avg_improvement_pct": round(float(imp.mean()), 2),
                "per_window_improvement_pct": {
                    w: round(float(v), 2) for w, v in imp.items()},
            }
    return {"per_model_horizon": per_mh, "wins_by_horizon": wins_by_horizon,
            "vs_reference": vs_reference, "reference": reference}
