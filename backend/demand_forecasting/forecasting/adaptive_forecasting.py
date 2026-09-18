"""Adaptive, per-series/per-target/per-horizon forecasting.

The selector compares four causal candidates:
    last_value, MA3, MA7, GBT
using chronological walk-forward MAE.  A challenger is promoted only when
its MAE is at least 5% lower than the current champion's MAE.  The selected
model and its data fingerprint are stored in an atomic JSON registry; GBT
artifacts are written atomically as well.

The module deliberately has no dependency on the HTTP layer.  It can be used
by the API and the forecasting CLI without changing the canonical data model.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import joblib
import numpy as np
import pandas as pd

from .baselines import baseline_last_value, baseline_moving_average
from .features import add_features
from .model_gbt import GBTConfig, add_imputation_indicators, feature_columns

logger = logging.getLogger(__name__)

MODEL_LAST_VALUE = "last_value"
MODEL_MA3 = "ma3"
MODEL_MA7 = "ma7"
MODEL_GBT = "gbt"
CANDIDATES = (MODEL_LAST_VALUE, MODEL_MA3, MODEL_MA7, MODEL_GBT)
DEFAULT_HORIZONS = (1, 3, 7)
PROMOTION_FACTOR = 0.95  # challenger must reduce MAE by >= 5%
REGISTRY_VERSION = 1
MIN_HISTORY = 7
DEFAULT_TEST_YEARS = 3


@dataclass(frozen=True)
class Selection:
    series_label: str
    target: str
    horizon: int
    model: str
    mae: float
    fingerprint: str
    artifact_path: Optional[str]
    evaluated_models: Dict[str, Optional[float]]
    n_eval: int
    selected_at: str


class AdaptiveRegistry:
    """Small JSON registry with atomic read/write semantics."""

    def __init__(self, root: str | os.PathLike[str]):
        self.root = Path(root)
        self.registry_path = self.root / "registry.json"
        self.models_dir = self.root / "models"

    def _read(self) -> Dict[str, Any]:
        try:
            with self.registry_path.open("r", encoding="utf-8") as fh:
                obj = json.load(fh)
            if not isinstance(obj, dict) or obj.get("version") != REGISTRY_VERSION:
                return {"version": REGISTRY_VERSION, "entries": {}}
            entries = obj.get("entries")
            if not isinstance(entries, dict):
                return {"version": REGISTRY_VERSION, "entries": {}}
            return obj
        except (OSError, ValueError, TypeError):
            # A corrupt/missing registry must never make inference unavailable.
            return {"version": REGISTRY_VERSION, "entries": {}}

    def get(self, key: str) -> Optional[dict]:
        return self._read()["entries"].get(key)

    def put(self, key: str, value: dict) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        obj = self._read()
        obj["version"] = REGISTRY_VERSION
        obj.setdefault("entries", {})[key] = value
        fd, tmp = tempfile.mkstemp(prefix="registry.", suffix=".tmp", dir=self.root)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(obj, fh, indent=2, sort_keys=True)
                fh.flush()
                os.fsync(fh.fileno())
            os.replace(tmp, self.registry_path)
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)

    def artifact_path(self, key: str) -> Path:
        self.models_dir.mkdir(parents=True, exist_ok=True)
        return self.models_dir / f"{key}.joblib"

    @staticmethod
    def key(series_label: str, target: str, horizon: int) -> str:
        raw = f"{series_label}\0{target}\0{int(horizon)}".encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:32]


def data_fingerprint(
    feats: pd.DataFrame,
    *,
    target: str,
    gap_method: str = "ffill",
    short_gap_max: int = 7,
) -> str:
    """Fingerprint every value that can affect the adaptive forecast.

    Includes the daily grid, target/status, and both raw price/arrival inputs
    used by the causal feature builder.  Configuration is included so changing
    gap handling also invalidates the registry entry.
    """
    cols = [
        c for c in (
            "date", "target", "value_status", "modal_price", "arrival_quantity",
            "modal_price_type", "min_price", "max_price",
        ) if c in feats.columns
    ]
    d = feats[cols].copy().sort_values("date").reset_index(drop=True)
    for c in d.columns:
        if pd.api.types.is_datetime64_any_dtype(d[c]):
            d[c] = d[c].astype("int64")
    hashed = pd.util.hash_pandas_object(d, index=False).values.tobytes()
    h = hashlib.sha256()
    h.update(hashed)
    h.update(f"target={target}|gap={gap_method}|max_gap={short_gap_max}".encode())
    return h.hexdigest()


def _candidate_prediction(model: str, history: pd.Series) -> float:
    if model == MODEL_LAST_VALUE:
        return baseline_last_value(history)
    if model == MODEL_MA3:
        return baseline_moving_average(history, window=3)
    if model == MODEL_MA7:
        return baseline_moving_average(history, window=7)
    raise ValueError(f"unsupported baseline model {model!r}")


def _walk_forward_folds(dates: pd.Series, n_years: int = DEFAULT_TEST_YEARS) -> List[Tuple[pd.Timestamp, pd.Timestamp]]:
    years = sorted(pd.to_datetime(dates).dt.year.unique().tolist())
    if len(years) < 2:
        return []
    # Prefer the latest complete historical years, excluding the latest data
    # year because it is normally still in progress.
    latest = max(years)
    candidates = [y for y in years if y < latest]
    if len(candidates) > n_years:
        candidates = candidates[-n_years:]
    return [(pd.Timestamp(f"{y}-01-01"), pd.Timestamp(f"{y}-12-31")) for y in candidates]


def _valid_eval_indices(feats: pd.DataFrame, horizon: int, start: pd.Timestamp, end: pd.Timestamp) -> np.ndarray:
    dates = pd.to_datetime(feats["date"])
    target_col = f"target_{horizon}d"
    if target_col not in feats.columns:
        return np.array([], dtype=int)
    mask = (
        dates.between(start, end)
        & feats[target_col].notna()
        & (feats["target"].notna().cumsum() >= MIN_HISTORY)
    )
    return np.flatnonzero(mask.to_numpy())


def _fit_gbt_for_fold(
    feats: pd.DataFrame,
    horizon: int,
    train_end: pd.Timestamp,
) -> Tuple[Any, List[str]]:
    """Fit one GBT using only labels whose future target stays pre-test."""
    data = add_imputation_indicators(feats)
    dates = pd.to_datetime(data["date"])
    target_col = f"target_{horizon}d"
    cutoff = train_end - pd.Timedelta(days=horizon)
    train = data[(dates <= cutoff) & data[target_col].notna()].copy()
    if len(train) < max(30, MIN_HISTORY * 3):
        raise ValueError(f"insufficient GBT training rows for horizon {horizon}: {len(train)}")

    cols = feature_columns(data)
    X = train[cols].astype("float64")
    y = train[target_col].astype("float64")
    config = GBTConfig(seed=42, n_jobs=1)
    import lightgbm as lgb  # lazy: baseline-only inference does not require LightGBM
    model = lgb.LGBMRegressor(**config.lgb_params())
    model.fit(X, y)
    return model, cols


def _evaluate_model(
    feats: pd.DataFrame,
    model: str,
    horizon: int,
    folds: Sequence[Tuple[pd.Timestamp, pd.Timestamp]],
) -> Tuple[float, int]:
    actuals: List[float] = []
    preds: List[float] = []
    data = add_imputation_indicators(feats)
    target_col = f"target_{horizon}d"

    for test_start, test_end in folds:
        idx = _valid_eval_indices(data, horizon, test_start, test_end)
        if len(idx) == 0:
            continue
        gbt = None
        cols = None
        if model == MODEL_GBT:
            try:
                gbt, cols = _fit_gbt_for_fold(data, horizon, test_start - pd.Timedelta(days=1))
            except Exception as exc:  # noqa: BLE001
                logger.warning("GBT fold failed h=%s: %s", horizon, exc)
                continue
        for i in idx:
            history = data["target"].iloc[: i + 1]
            actual = float(data[target_col].iloc[i])
            if model == MODEL_GBT:
                row = data.iloc[[i]]
                pred = float(gbt.predict(row[cols].astype("float64"))[0])
            else:
                pred = float(_candidate_prediction(model, history))
            if np.isfinite(pred) and np.isfinite(actual):
                actuals.append(actual)
                preds.append(pred)

    if not actuals:
        return float("nan"), 0
    return float(np.mean(np.abs(np.asarray(actuals) - np.asarray(preds)))), len(actuals)


def select_model(
    feats: pd.DataFrame,
    *,
    series_label: str,
    target: str,
    horizon: int,
) -> Tuple[str, float, Dict[str, Optional[float]], int]:
    """Select a champion by walk-forward MAE with the 5% promotion rule."""
    folds = _walk_forward_folds(feats["date"])
    if not folds:
        # No historical folds: safe baseline rather than an unvalidated GBT.
        return MODEL_MA3, float("nan"), {m: None for m in CANDIDATES}, 0

    scores: Dict[str, Optional[float]] = {}
    counts: Dict[str, int] = {}
    for model in CANDIDATES:
        try:
            score, n = _evaluate_model(feats, model, horizon, folds)
        except Exception as exc:  # noqa: BLE001
            logger.warning("candidate %s failed for %s h=%s: %s", model, series_label, horizon, exc)
            score, n = float("nan"), 0
        scores[model] = None if not np.isfinite(score) else score
        counts[model] = n

    # Safe initial champion: MA3, then last value if MA3 cannot be scored.
    champion = MODEL_MA3 if scores[MODEL_MA3] is not None else MODEL_LAST_VALUE
    champion_score = scores.get(champion)
    if champion_score is None:
        valid = [(m, s) for m, s in scores.items() if s is not None]
        if not valid:
            return MODEL_MA3, float("nan"), scores, 0
        champion, champion_score = min(valid, key=lambda x: (x[1], CANDIDATES.index(x[0])))

    # Deterministic promotion order.  Every promotion must clear 5%.
    for model in CANDIDATES:
        score = scores.get(model)
        if model == champion or score is None or champion_score is None:
            continue
        if score <= champion_score * PROMOTION_FACTOR:
            champion, champion_score = model, score

    return champion, float(champion_score), scores, max(counts.values() or [0])


def _train_final_gbt(feats: pd.DataFrame, horizon: int) -> dict:
    data = add_imputation_indicators(feats)
    target_col = f"target_{horizon}d"
    train = data[data[target_col].notna()].copy()
    cols = feature_columns(data)
    if len(train) < max(30, MIN_HISTORY * 3):
        raise ValueError(f"insufficient final GBT training rows for horizon {horizon}: {len(train)}")
    import lightgbm as lgb
    config = GBTConfig(seed=42, n_jobs=1)
    model = lgb.LGBMRegressor(**config.lgb_params())
    model.fit(train[cols].astype("float64"), train[target_col].astype("float64"))
    return {"model": model, "feature_names": list(cols), "horizon": int(horizon), "target": target_col,
            "config": config}


def _atomic_joblib(obj: Any, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=path.stem + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as fh:
            joblib.dump(obj, fh)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


class AdaptiveForecaster:
    """Registry-backed adaptive forecaster for one series at a time."""

    def __init__(self, registry_dir: str, *, gap_method: str = "ffill", short_gap_max: int = 7):
        self.registry = AdaptiveRegistry(registry_dir)
        self.gap_method = gap_method
        self.short_gap_max = short_gap_max

    def _selection(
        self,
        feats: pd.DataFrame,
        *,
        series_label: str,
        target: str,
        horizon: int,
    ) -> Selection:
        fp = data_fingerprint(feats, target=target, gap_method=self.gap_method, short_gap_max=self.short_gap_max)
        key = self.registry.key(series_label, target, horizon)
        old = self.registry.get(key)
        if old and old.get("fingerprint") == fp:
            model = str(old.get("model", MODEL_MA3))
            fields = Selection.__dataclass_fields__
            if (
                model in CANDIDATES
                and all(k in old for k in fields)
                and (model != MODEL_GBT or (old.get("artifact_path") and os.path.isfile(old["artifact_path"])))
            ):
                return Selection(**{k: old[k] for k in fields})

        try:
            model, score, scores, n_eval = select_model(
                feats, series_label=series_label, target=target, horizon=horizon)
            artifact_path = None
            if model == MODEL_GBT:
                try:
                    artifact = _train_final_gbt(feats, horizon)
                    artifact_path = str(self.registry.artifact_path(key))
                    _atomic_joblib(artifact, Path(artifact_path))
                except Exception as exc:  # noqa: BLE001
                    logger.exception("final GBT training failed; falling back to MA3")
                    model = MODEL_MA3 if feats["target"].dropna().shape[0] >= 3 else MODEL_LAST_VALUE
                    score = scores.get(model) if scores.get(model) is not None else float("nan")
                    artifact_path = None
                    scores[MODEL_GBT] = None
                    logger.warning("adaptive GBT fallback: %s", exc)

            entry = Selection(
                series_label=series_label,
                target=target,
                horizon=int(horizon),
                model=model,
                mae=float(score),
                fingerprint=fp,
                artifact_path=artifact_path,
                evaluated_models=scores,
                n_eval=int(n_eval),
                selected_at=pd.Timestamp.now("UTC").isoformat(),
            )
            self.registry.put(key, entry.__dict__)
            return entry
        except Exception as exc:  # noqa: BLE001
            logger.exception("adaptive selection failed; using safe baseline")
            # A failed selection never blocks inference.
            model = MODEL_MA3 if feats["target"].dropna().shape[0] >= 3 else MODEL_LAST_VALUE
            entry = Selection(series_label, target, int(horizon), model, float("nan"), fp, None,
                              {m: None for m in CANDIDATES}, 0, pd.Timestamp.now("UTC").isoformat())
            try:
                self.registry.put(key, entry.__dict__)
            except Exception:
                logger.warning("could not persist fallback registry entry", exc_info=True)
            return entry

    def forecast(
        self,
        feats: pd.DataFrame,
        *,
        series_label: str,
        target: str,
        horizons: Sequence[int] = DEFAULT_HORIZONS,
    ) -> List[dict]:
        data = add_features(feats, horizons=sorted(set(int(h) for h in horizons)), include_arrivals=True)
        data = add_imputation_indicators(data)
        history = data["target"]
        as_of = pd.Timestamp(data["date"].iloc[-1])
        results = []
        for horizon in sorted(set(int(h) for h in horizons)):
            sel = self._selection(data, series_label=series_label, target=target, horizon=horizon)
            pred = float("nan")
            if sel.model == MODEL_GBT and sel.artifact_path:
                try:
                    artifact = joblib.load(sel.artifact_path)
                    cols = artifact["feature_names"]
                    pred = float(artifact["model"].predict(data.iloc[[-1]][cols].astype("float64"))[0])
                except Exception as exc:  # noqa: BLE001
                    logger.warning("GBT artifact unusable; using MA3 fallback: %s", exc)
                    sel = Selection(sel.series_label, sel.target, sel.horizon, MODEL_MA3, sel.mae,
                                    sel.fingerprint, None, sel.evaluated_models, sel.n_eval, sel.selected_at)
                    try:
                        self.registry.put(
                            self.registry.key(series_label, target, horizon),
                            sel.__dict__,
                        )
                    except Exception:
                        logger.warning("could not persist GBT artifact fallback", exc_info=True)
            if not np.isfinite(pred):
                pred = _candidate_prediction(sel.model, history)
            if not np.isfinite(pred):
                pred = _candidate_prediction(MODEL_MA3, history) if len(history.dropna()) >= 3 else _candidate_prediction(MODEL_LAST_VALUE, history)
            results.append({
                "horizon_days": horizon,
                "target": target,
                "as_of_date": str(as_of.date()),
                "target_date": str((as_of + pd.Timedelta(days=horizon)).date()),
                "predicted_value": float(pred),
                "model": sel.model,
                "mae": None if not np.isfinite(sel.mae) else float(sel.mae),
                "fingerprint": sel.fingerprint,
                "promotion_threshold": 0.05,
                "evaluated_models": sel.evaluated_models,
                "n_eval": sel.n_eval,
            })
        return results
