"""Gradient-boosted tree forecaster for one series (LightGBM).

The first ML model: a direct (per-horizon) LightGBM regressor on the existing
CAUSAL feature set produced by ``features.add_features``.

CORRECTNESS RULES (enforced structurally, not by convention):

* No future leakage: the feature matrix is selected by exclusion -- every
  ``target_*`` column (a future value), and every audit/label column, is
  removed. Only causal features (lags, rollings, momentum, seasonal,
  arrival features) plus the target's *known-at-t* status indicators remain.
* No shuffling: rows stay in chronological order; the existing
  ``temporal_split`` train/validation/test blocks are reused unchanged.
* Imputation is explicit: an ``is_imputed`` indicator feature tells the model
  which history rows were filled, and evaluation rows whose *future* target
  was imputed are reported separately from genuinely observed ones.
* Determinism: fixed seed, single thread, LightGBM ``deterministic=True``.
"""

import logging
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd

from .baselines import (
    baseline_last_value, baseline_moving_average, baseline_seasonal_naive,
)
from .evaluation import mae, mape, rmse, smape, temporal_split

logger = logging.getLogger(__name__)

# Columns that may NEVER be used as features (future or audit columns).
# Includes the DPI provenance/raw-norm columns: the string status columns are
# non-numeric, and dpi_ratio / price_relative / qty_relative / price_norm /
# qty_norm are the same-period quantities that feed the target (current-target
# / raw-norm peeking would be leakage). Only the engineered causal features
# from add_features() + the imputation indicator are allowed as features.
_NON_FEATURE_COLS = {
    "date", "target", "value_status", "modal_price_type", "modal_price",
    "min_price", "max_price", "arrival_quantity", "sources", "n_sources",
    "dpi_ratio", "price_norm", "qty_norm", "price_relative", "qty_relative",
    "price_value_status", "arrival_value_status", "dpi_value_status",
}


def feature_columns(df: pd.DataFrame) -> List[str]:
    """Selects the causal feature columns from a feature-enriched frame.

    Structural exclusion: any column starting with ``target_`` is a future
    value at horizon h and is never a feature. Audit/status columns are
    excluded too. Everything else numeric (lags, rollings, momentum,
    seasonal, arrival features, indicators) is kept.
    """
    feats = []
    for c in df.columns:
        if c in _NON_FEATURE_COLS or (
                c.startswith("target_") and c != "target_is_imputed"):
            continue
        feats.append(c)
    return feats


def add_imputation_indicators(df: pd.DataFrame) -> pd.DataFrame:
    """Adds explicit indicators so the model can tell imputed from observed.

    ``target_is_imputed``: 1 when the value at time t was gap-filled
    (value_status == 'imputed'), 0 when genuinely observed. This keeps the
    imputation visible to the model instead of silently treating filled
    values as real observations.
    """
    out = df.copy()
    out["target_is_imputed"] = (
        out["value_status"].eq("imputed").astype("float64"))
    return out


@dataclass
class GBTConfig:
    """Deterministic LightGBM configuration (small, defensible defaults)."""
    objective: str = "regression"
    n_estimators: int = 400
    learning_rate: float = 0.05
    num_leaves: int = 31
    min_child_samples: int = 20
    subsample: float = 1.0
    colsample_bytree: float = 0.9
    reg_lambda: float = 1.0
    seed: int = 42
    n_jobs: int = 1

    def lgb_params(self) -> Dict[str, Any]:
        return {
            "objective": self.objective,
            "n_estimators": self.n_estimators,
            "learning_rate": self.learning_rate,
            "num_leaves": self.num_leaves,
            "min_child_samples": self.min_child_samples,
            "subsample": self.subsample,
            "colsample_bytree": self.colsample_bytree,
            "reg_lambda": self.reg_lambda,
            "random_state": self.seed,
            "deterministic": True,
            "force_row_wise": True,
            "n_jobs": self.n_jobs,
            "verbosity": -1,
        }


@dataclass
class ImputationCounts:
    """How many rows per split contain imputed source values."""
    train_rows: int = 0
    validation_rows: int = 0
    test_rows: int = 0
    train_imputed: int = 0
    validation_imputed: int = 0
    test_imputed: int = 0
    # rows whose FUTURE target (t+h) was genuinely observed (strict eval set)
    test_strict_observed: int = 0


@dataclass
class TrainedGBT:
    """A trained per-horizon model plus everything needed to reuse it."""
    model: Any
    feature_names: List[str]
    horizon: int
    config: GBTConfig
    series_label: str
    split_sizes: Dict[str, int]
    imputation: ImputationCounts
    train_time_sec: float
    feature_importance: Dict[str, float] = field(default_factory=dict)

    def predict_matrix(self, feats: pd.DataFrame) -> np.ndarray:
        """Predicts from a feature-enriched frame (one row per date)."""
        X = add_imputation_indicators(feats)[self.feature_names]
        return self.model.predict(X.astype("float64"))


def _future_status(df: pd.DataFrame, horizon: int) -> pd.Series:
    """value_status of the day t+h (causal-safe: used only for eval masks)."""
    return df["value_status"].shift(-horizon)


def make_supervised(feats: pd.DataFrame, horizon: int
                    ) -> Tuple[pd.DataFrame, pd.Series, pd.Series]:
    """Returns (X, y, strict_observed_mask) for one horizon.

    ``strict_observed_mask`` is True where the target at t+h exists AND was
    genuinely observed (not imputed), for honest evaluation.
    """
    data = add_imputation_indicators(feats)
    cols = feature_columns(data)
    X = data[cols].astype("float64")
    y = data[f"target_{horizon}d"]
    strict = _future_status(data, horizon).eq("observed") & y.notna()
    return X, y, strict


def train_gbt(
    feats: pd.DataFrame,
    horizon: int,
    series_label: str = "",
    train_frac: float = 0.70,
    val_frac: float = 0.15,
    config: Optional[GBTConfig] = None,
) -> Tuple[TrainedGBT, Dict[str, Any]]:
    """Trains one direct per-horizon LightGBM model.

    Reuses the existing chronological ``temporal_split`` (train 70% /
    validation 15% / test 15% by default). The validation block is available
    for future tuning but is NOT used for fitting (no early stopping on
    random internal splits) -- fitting depends on train data only.
    Returns (trained artifact, metrics dict including baseline comparison).
    """
    config = config or GBTConfig()
    data = add_imputation_indicators(feats)
    split = temporal_split(data, train_frac=train_frac, val_frac=val_frac)
    X_cols = feature_columns(data)

    X_train = split.train[X_cols].astype("float64")
    y_train = split.train[f"target_{horizon}d"]
    keep = y_train.notna()
    X_train, y_train = X_train[keep], y_train[keep]

    t0 = time.perf_counter()
    model = lgb.LGBMRegressor(**config.lgb_params())
    model.fit(X_train, y_train)
    train_time = time.perf_counter() - t0

    imp = ImputationCounts(
        train_rows=len(split.train),
        validation_rows=len(split.validation),
        test_rows=len(split.test),
        train_imputed=int(split.train["value_status"].eq("imputed").sum()),
        validation_imputed=int(
            split.validation["value_status"].eq("imputed").sum()),
        test_imputed=int(split.test["value_status"].eq("imputed").sum()),
        test_strict_observed=int(
            (_future_status(split.test, horizon).eq("observed")
             & split.test[f"target_{horizon}d"].notna()).sum()),
    )

    artifact = TrainedGBT(
        model=model,
        feature_names=list(X_cols),
        horizon=horizon,
        config=config,
        series_label=series_label,
        split_sizes={"train": len(split.train), "validation":
                     len(split.validation), "test": len(split.test)},
        imputation=imp,
        train_time_sec=train_time,
        feature_importance={
            c: float(v) for c, v in
            sorted(zip(X_cols, model.feature_importances_),
                   key=lambda kv: -kv[1])
        },
    )

    metrics = evaluate_against_baselines(
        artifact, data, horizon=horizon,
        train_frac=train_frac, val_frac=val_frac)
    return artifact, metrics


def evaluate_against_baselines(
    artifact: TrainedGBT,
    data: pd.DataFrame,
    horizon: Optional[int] = None,
    train_frac: float = 0.70,
    val_frac: float = 0.15,
) -> Dict[str, Any]:
    """ML vs baselines on the SAME untouched test rows.

    For each test row t with a valid target at t+h:
      - ML: direct model prediction from causal features at t.
      - last_value / moving_average(7) / seasonal_naive(7): computed from
        the target history up to and including t (causal), mirroring
        ``evaluation.walk_forward_evaluate``.
    Metrics are reported on all valid test rows and on the strict subset
    where the future target was genuinely observed (not imputed).
    """
    h = horizon or artifact.horizon
    d = data.sort_values("date").reset_index(drop=True)
    split = temporal_split(d, train_frac=train_frac, val_frac=val_frac)
    y_true, strict_mask, dates = [], [], []
    ml_preds, lv_preds, ma_preds, sn_preds = [], [], [], []
    target_col = f"target_{h}d"
    fut_status = _future_status(d, h)
    for i in split.test.index:
        actual = d[target_col].iloc[i]
        if pd.isna(actual):
            continue
        history = d["target"].iloc[: i + 1]
        if len(history.dropna()) < 7:
            continue
        X = d.iloc[[i]][artifact.feature_names].astype("float64")
        y_true.append(float(actual))
        strict_mask.append(bool(fut_status.iloc[i] == "observed"))
        dates.append(d["date"].iloc[i])
        ml_preds.append(float(artifact.model.predict(X)[0]))
        lv_preds.append(baseline_last_value(history, h))
        ma_preds.append(baseline_moving_average(history, 7, h))
        sn_preds.append(baseline_seasonal_naive(history, h, 7))

    a = np.asarray(y_true, dtype=float)
    result: Dict[str, Any] = {
        "n_eval": len(a),
        "n_strict_observed": int(np.sum(strict_mask)),
        "horizon": h,
    }

    def _metrics(a, p):
        return {"mae": mae(a, p), "rmse": rmse(a, p),
                "smape": smape(a, p), "mape": mape(a, p)}

    preds_all = {
        "gbt_ml": np.asarray(ml_preds, dtype=float),
        "last_value": np.asarray(lv_preds, dtype=float),
        "moving_average": np.asarray(ma_preds, dtype=float),
        "seasonal_naive": np.asarray(sn_preds, dtype=float),
    }
    result["models"] = {n: _metrics(a, p) for n, p in preds_all.items()}
    strict = np.asarray(
        strict_mask,
        dtype=bool,
    )

    if strict.size == 0 or not strict.any():
        result["models_strict_observed"] = {}
    else:
        result["models_strict_observed"] = {
            n: _metrics(
                a[strict],
                p[strict],
            )
            for n, p in preds_all.items()
        }
    return result


# ------------------------------------------------------------ persistence --
def save_model(artifact: TrainedGBT, path: str) -> None:
    """Persists the trained model + metadata (joblib)."""
    joblib.dump(artifact, path)


def load_model(path: str) -> TrainedGBT:
    """Loads a persisted :class:`TrainedGBT` artifact."""
    return joblib.load(path)


# -------------------------------------------------- validation-based tuning --
# Small, controlled grid: each combo is cheap, the search space is fixed and
# documented. Selection uses ONLY the validation block; the test set is never
# touched until the final single evaluation of the selected model.
DEFAULT_SEARCH_GRID: Tuple[Dict[str, Any], ...] = (
    {"num_leaves": 15, "learning_rate": 0.05, "min_child_samples": 20,
     "reg_lambda": 1.0},
    {"num_leaves": 31, "learning_rate": 0.05, "min_child_samples": 20,
     "reg_lambda": 1.0},
    {"num_leaves": 31, "learning_rate": 0.05, "min_child_samples": 50,
     "reg_lambda": 1.0},
    {"num_leaves": 15, "learning_rate": 0.03, "min_child_samples": 50,
     "reg_lambda": 10.0},
    {"num_leaves": 31, "learning_rate": 0.03, "min_child_samples": 20,
     "reg_lambda": 10.0},
    {"num_leaves": 7, "learning_rate": 0.05, "min_child_samples": 50,
     "reg_lambda": 10.0},
)


def tune_gbt(
    feats: pd.DataFrame,
    horizon: int,
    series_label: str = "",
    train_frac: float = 0.70,
    val_frac: float = 0.15,
    grid: Optional[Tuple[Dict[str, Any], ...]] = None,
    max_estimators: int = 2000,
    stopping_rounds: int = 50,
    seed: int = 42,
) -> Tuple[TrainedGBT, Dict[str, Any]]:
    """Hyperparameter search with validation-based early stopping.

    Protocol (leakage-safe):
      1. Chronological temporal_split -- train 70% / validation 15% / test 15%.
      2. For each grid combo: fit on TRAIN only with early stopping monitored
         on the VALIDATION block (LightGBM callback, ``stopping_rounds``);
         ``max_estimators`` is a generous cap -- the best iteration is chosen
         by validation MAE, never by the test set.
      3. Select the combo with the lowest validation MAE.
      4. Evaluate the selected model ONCE on the untouched test block via
         :func:`evaluate_against_baselines`.
    """
    grid = grid or DEFAULT_SEARCH_GRID
    data = add_imputation_indicators(feats)
    split = temporal_split(data, train_frac=train_frac, val_frac=val_frac)
    X_cols = feature_columns(data)

    X_train = split.train[X_cols].astype("float64")
    y_train = split.train[f"target_{horizon}d"]
    keep_tr = y_train.notna()
    X_train, y_train = X_train[keep_tr], y_train[keep_tr]

    X_val = split.validation[X_cols].astype("float64")
    y_val = split.validation[f"target_{horizon}d"]
    keep_va = y_val.notna()
    X_val, y_val = X_val[keep_va], y_val[keep_va]

    base_params = GBTConfig(seed=seed).lgb_params()
    base_params["n_estimators"] = max_estimators

    best_model = None
    best_val_mae = float("inf")
    best_combo: Dict[str, Any] = {}
    trials: List[Dict[str, Any]] = []
    for combo in grid:
        params = {**base_params, **combo}
        model = lgb.LGBMRegressor(**params)
        try:
            model.fit(  # LightGBM >= 4.6: eval_set deprecated
                X_train, y_train,
                eval_X=X_val, eval_y=y_val,
                eval_metric="l1",
                callbacks=[lgb.early_stopping(stopping_rounds, verbose=False),
                           lgb.log_evaluation(0)],
            )
        except TypeError:
            model.fit(  # older LightGBM
                X_train, y_train,
                eval_set=[(X_val, y_val)],
                eval_metric="l1",
                callbacks=[lgb.early_stopping(stopping_rounds, verbose=False),
                           lgb.log_evaluation(0)],
            )
        val_mae = mae(y_val.to_numpy(dtype=float),
                      model.predict(X_val))
        trials.append({**combo, "best_iteration":
                       int(getattr(model, "best_iteration_", 0) or
                           params["n_estimators"]),
                       "validation_mae": val_mae})
        if val_mae < best_val_mae:
            best_val_mae, best_model, best_combo = val_mae, model, combo

    best_iter = int(getattr(best_model, "best_iteration_", 0) or
                    max_estimators)
    config = GBTConfig(
        n_estimators=best_iter,
        learning_rate=best_combo["learning_rate"],
        num_leaves=best_combo["num_leaves"],
        min_child_samples=best_combo["min_child_samples"],
        reg_lambda=best_combo["reg_lambda"],
        seed=seed,
    )

    imp = ImputationCounts(
        train_rows=len(split.train),
        validation_rows=len(split.validation),
        test_rows=len(split.test),
        train_imputed=int(split.train["value_status"].eq("imputed").sum()),
        validation_imputed=int(
            split.validation["value_status"].eq("imputed").sum()),
        test_imputed=int(split.test["value_status"].eq("imputed").sum()),
        test_strict_observed=int(
            (_future_status(split.test, horizon).eq("observed")
             & split.test[f"target_{horizon}d"].notna()).sum()),
    )

    artifact = TrainedGBT(
        model=best_model,
        feature_names=list(X_cols),
        horizon=horizon,
        config=config,
        series_label=series_label,
        split_sizes={"train": len(split.train), "validation":
                     len(split.validation), "test": len(split.test)},
        imputation=imp,
        train_time_sec=0.0,
        feature_importance={
            c: float(v) for c, v in
            sorted(zip(X_cols, best_model.feature_importances_),
                   key=lambda kv: -kv[1])
        },
    )

    metrics = evaluate_against_baselines(
        artifact, data, horizon=horizon,
        train_frac=train_frac, val_frac=val_frac)
    metrics["validation_mae"] = best_val_mae
    metrics["best_combo"] = best_combo
    metrics["best_iteration"] = best_iter
    metrics["trials"] = trials
    return artifact, metrics

