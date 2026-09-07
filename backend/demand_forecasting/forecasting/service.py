"""Production-facing forecasting service interface.

Wraps the validated pressure/market-outlook artifacts behind one clean
entry point for the current API.

The current API serves:
  * demand-pressure outlook
  * data quality
  * provenance
  * freshness

Legacy price forecasting remains available through price_forecast() but is
intentionally not executed by full_outlook() until refreshed and revalidated.

DESIGN RULES
------------
* Read-only: never trains, never writes to the database, never mutates
  production modules. Artifacts are loaded from disk as-is.
* Series safety: the artifact's recorded series_label must match the requested
  series, otherwise the request is rejected (no silent cross-series reuse).
* Feature parity: features are rebuilt with the same include_arrivals setting
  the artifact was trained with (inferred from its feature names), so
  predict_matrix() sees exactly the columns it expects.
* Everything returned is JSON-serializable via .to_dict() so a future API or
  frontend can consume it without further reshaping.
"""

from __future__ import annotations

import logging
import math as _math
import os
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple

import duckdb
import pandas as pd

from .dataset import GapConfig, build_dataset
from .demand_pressure import DEMAND_PRESSURE_DISCLAIMER, build_demand_pressure
from .pressure_data import build_pressure_base
from .pressure_artifacts import pressure_artifact_path
from .features import add_features
from .intervals import IntervalCalibration, load_calibration
from .model_gbt import load_model
from .readiness import assess_series
from .series import DEFAULT_DB_PATH, SeriesConfig, SeriesKey
from data_collector.client_ceda import _normalize_market_name

logger = logging.getLogger(__name__)

DEFAULT_PRICE_MODEL_FMT = os.path.join("data", "_gbt_h{h}.joblib")
DEFAULT_DPI_MODEL_FMT = os.path.join("data", "_gbt_dpi_h{h}.joblib")
# LEGACY pressure artifact layout (Pune(Pimpri) pre-multi-market). Kept as
# the fallback for the "punepimpri" market key only; other markets resolve to
# data/pressure/<market-key>/_gbt_pressure_h{h}.joblib via
# pressure_artifacts.pressure_artifact_path. See pressure_artifacts.py.
DEFAULT_PRESSURE_MODEL_FMT = os.path.join(
    "data", "_gbt_pressure_h{h}.joblib"
)

# Readiness aggregates restricted to one series; varieties/grades are collapsed
# because the caller may leave them as the wildcard "All".
_SERIES_QUALITY_SQL = """
    SELECT commodity, state, district, market,
           MIN(variety)                                               AS variety,
           MIN(grade)                                                 AS grade,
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
           CAST(GROUP_CONCAT(DISTINCT source) AS VARCHAR)             AS sources,
           MIN(price_unit)                                            AS price_unit,
           MIN(quantity_unit)                                         AS quantity_unit
    FROM daily_mandi_prices
    WHERE LOWER(commodity) = LOWER(?) AND LOWER(state) = LOWER(?)
      AND LOWER(district) = LOWER(?) AND LOWER(market) = LOWER(?)
    GROUP BY commodity, state, district, market
"""

_DPI_HIGH, _DPI_LOW = 1.10, 0.90

# Historical tercile cut points of the merged-series log-DPI distribution,
# converted to ratio-DPI space via exp() so they are consistent with the
# ratio-DPI values exposed by the API. Documented as DATA-DERIVED, NOT
# universal economic thresholds.
_PRESSURE_SCORE_LOW = _math.exp(-0.084)
_PRESSURE_SCORE_HIGH = _math.exp(0.427)

# Dataclasses --------------------------------------------------------------


@dataclass
class Freshness:
    """Explicit model-vs-latest-data staleness metadata. Never hidden."""

    source_used_for_model: str
    source_used_for_latest_observation: Optional[str]
    model_as_of_date: Optional[str]
    latest_available_market_data_date: Optional[str]
    staleness_days: Optional[int]
    forecast_is_current: bool
    inference_state: str
    sources_in_database: List[str]
    max_staleness_days: int
    warnings: List[str]

    def to_dict(self) -> dict:
        return dict(self.__dict__)


class SeriesMismatchError(ValueError):
    """The requested series does not match the artifact's trained series."""


class ModelNotAvailableError(FileNotFoundError):
    """No trained artifact exists for the requested target/horizon."""


@dataclass(frozen=True)
class SeriesIdentifier:
    """Explicit identity of the series to forecast (wildcards allowed)."""

    commodity: str
    state: str
    district: str
    market: str
    variety: str = "All"
    grade: str = "All"

    def key(self) -> SeriesKey:
        return SeriesKey(**self.__dict__)

    def label(self) -> str:
        return self.key().label()


@dataclass
class ForecastPoint:
    horizon_days: int
    target: str
    as_of_date: str
    target_date: str
    predicted_value: float
    model_path: str
    lower_bound: Optional[float] = None
    upper_bound: Optional[float] = None
    interval_method: Optional[str] = None
    interval_quantiles: Optional[List[float]] = None
    calibration_sample_size: Optional[int] = None
    interval_is_empirical: bool = True

    def to_dict(self) -> dict:
        d = dict(self.__dict__)
        return d


@dataclass
class DemandPressureOutlook:
    as_of_date: Optional[str]
    latest_dpi: Optional[float]
    # Backward-compatible alias of current_pressure_interpretation.
    interpretation: str
    # CURRENT/latest observed market condition (from latest_dpi).
    current_pressure_category: Optional[str] = None
    current_pressure_interpretation: Optional[str] = None
    horizon_days: int = 0
    predicted_dpi: Optional[float] = None
    predicted_target_date: Optional[str] = None
    dpi_defined_days: int = 0
    latest_arrival_date: Optional[str] = None
    dpi_staleness_days: Optional[int] = None
    dpi_is_current: bool = False
    disclaimer: str = DEMAND_PRESSURE_DISCLAIMER
    # Predicted ratio-DPI (log-DPI model output converted via exp()).
    pressure_score: Optional[float] = None
    pressure_category: Optional[str] = None
    unavailable_reason: Optional[str] = None

    def to_dict(self) -> dict:
        return dict(self.__dict__)


def _pressure_category(score: Optional[float]) -> Optional[str]:
    """Map a ratio-DPI score to LOW/NORMAL/HIGH using historical terciles.

    Cut points are the merged-series log-DPI terciles converted to ratio-DPI
    via exp(); documented as data-derived, not universal economic thresholds.
    Null score -> None (pressure unavailable).
    """
    if score is None:
        return None
    if score < _PRESSURE_SCORE_LOW:
        return "LOW"
    if score > _PRESSURE_SCORE_HIGH:
        return "HIGH"
    return "NORMAL"


@dataclass
class DataQuality:
    eligible: bool
    reasons: List[str]
    n_obs: int
    first_date: str
    last_date: str
    span_days: int
    obs_days: int
    gap_pct: float
    modal_coverage_pct: float
    modal_imputed: int
    arrival_coverage_pct: float
    sources: str
    price_unit: Optional[str]
    quantity_unit: Optional[str]
    dataset_value_status: Dict[str, int]
    dataset_rows: int
    dataset_last_date: Optional[str]

    def to_dict(self) -> dict:
        return dict(self.__dict__)


@dataclass
class Provenance:
    series_label: str
    model_path: str
    artifact_series_label: str
    horizon_days: int
    model_params: Dict[str, Any]
    seed: int
    train_time_sec: float
    split_sizes: Dict[str, int]
    imputation: Dict[str, int]
    feature_names: List[str]
    top_feature_importance: Dict[str, float]
    include_arrivals_features: bool

    def to_dict(self) -> dict:
        return dict(self.__dict__)


@dataclass
class ForecastResponse:
    series: Dict[str, str]
    generated_at: str
    price_forecasts: List[ForecastPoint]
    demand_pressure: Optional[DemandPressureOutlook]
    data_quality: Optional[DataQuality]
    provenance: List[Provenance]
    freshness: Optional[Freshness] = None
    warnings: List[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "series": self.series,
            "generated_at": self.generated_at,
            "price_forecasts": [p.to_dict() for p in self.price_forecasts],
            "demand_pressure": (self.demand_pressure.to_dict()
                                if self.demand_pressure else None),
            "data_quality": (self.data_quality.to_dict()
                             if self.data_quality else None),
            "provenance": [p.to_dict() for p in self.provenance],
            "freshness": (self.freshness.to_dict()
                          if self.freshness else None),
            "warnings": list(self.warnings),
        }


def _current_pressure_category(v: Optional[float]) -> Optional[str]:
    """Classify the CURRENT/latest observed DPI into HIGH/NORMAL/LOW.

    Uses the latest observed ratio-DPI against fixed thresholds:
      > 1.1 -> HIGH, 0.9..1.1 (inclusive) -> NORMAL, < 0.9 -> LOW.
    None (no latest valid arrival quantity) -> None (unavailable).

    NOTE: this describes the current/latest market condition only and must
    never be populated from the FORECAST category (_pressure_category).
    """
    if v is None:
        return None
    if v > _DPI_HIGH:
        return "HIGH"
    if v < _DPI_LOW:
        return "LOW"
    return "NORMAL"


def _current_pressure_interpretation(v: Optional[float]) -> str:
    """Farmer-facing interpretation of the CURRENT/latest market pressure.

    Describes only the current observed condition (price vs recent arrivals).
    Never claims measured buyer demand and never invents causes or advice.
    """
    if v is None:
        return ("Market pressure is unavailable because recent arrival "
                "data is insufficient.")
    if v > _DPI_HIGH:
        return ("High market pressure: prices are relatively high compared "
                "with recent market arrivals.")
    if v < _DPI_LOW:
        return ("Low market pressure: arrivals are relatively high compared "
                "with prices.")
    return ("Normal market pressure: prices and arrivals are broadly in "
            "line with recent market levels.")


class ForecastService:
    """Loads validated artifacts and serves forecasts for one series."""

    def __init__(self, db_path: str = DEFAULT_DB_PATH,
                 price_model_fmt: str = DEFAULT_PRICE_MODEL_FMT,
                 dpi_model_fmt: str = DEFAULT_DPI_MODEL_FMT,
                 pressure_model_fmt: str = DEFAULT_PRESSURE_MODEL_FMT,
                 gap_cfg: Optional[GapConfig] = None,
                 model_source: str = "ceda",
                 max_staleness_days: int = 7,
                 interval_calibration_path: Optional[str] = None) -> None:
        self.db_path = db_path
        self.price_model_fmt = price_model_fmt
        self.dpi_model_fmt = dpi_model_fmt
        self.pressure_model_fmt = pressure_model_fmt
        self.gap_cfg = gap_cfg or GapConfig()
        # The source the artifacts were trained on. The model dataset is
        # built from THIS source only; other sources are never concatenated.
        self.model_source = model_source
        # A model whose inference state is older than this many days relative
        # to the latest available market data is reported as stale.
        self.max_staleness_days = max_staleness_days
        # Optional path to a persisted per-horizon empirical calibration
        # artifact (see forecasting/intervals.py). None disables intervals.
        self.interval_calibration_path = interval_calibration_path
        self._interval_cache: Dict[int, IntervalCalibration] | None = None

    # ------------------------------------------------------------ internals
    def _intervals(self) -> Dict[int, IntervalCalibration]:
        """Loads (and caches) the per-horizon prediction calibration.

        If no calibration artifact is configured or present, returns {} so the
        service degrades gracefully to point forecasts (no interval metadata).
        """
        if self.interval_calibration_path is None:
            return {}
        if self._interval_cache is None:
            try:
                self._interval_cache = load_calibration(self.interval_calibration_path)
            except FileNotFoundError:
                logger.warning("No interval calibration artifact at %r; "
                               "serving point forecasts without ranges",
                               self.interval_calibration_path)
                self._interval_cache = {}
        return self._interval_cache
    def _load_artifact(self, path_fmt: str, horizon: int,
                       target: str) -> Tuple[Any, bool]:
        path = path_fmt.format(h=horizon)
        if not os.path.exists(path):
            raise ModelNotAvailableError(
                f"No trained {target} artifact for horizon {horizon}d "
                f"at {path!r}")
        artifact = load_model(path)
        # include_arrivals must match training, else feature columns mismatch.
        include_arrivals = any(
            str(f).startswith("arrival") for f in artifact.feature_names)
        return artifact, include_arrivals

    @staticmethod
    def _check_series(artifact: Any, ident: SeriesIdentifier) -> None:
        trained = str(getattr(artifact, "series_label", "") or "")
        # DPI artifacts record their series with a trailing "|DPI" tag.
        if trained.endswith("|DPI"):
            trained = trained[:-len("|DPI")]
        wanted = ident.label()
        if trained and not ForecastService._same_series(trained, wanted):
            raise SeriesMismatchError(
                f"Artifact was trained on {trained!r}, requested {wanted!r}. "
                "Refusing to serve a cross-series forecast.")

    @staticmethod
    def _same_series(trained: str, wanted: str) -> bool:
        """Exact match on commodity/state/district/variety/grade; market is
        compared via _normalize_market_name so that spellings like
        "Pune(Pimpri)" and "Pune Pimpri" are treated as the same market."""
        t_parts = trained.split(" | ")
        w_parts = wanted.split(" | ")
        if len(t_parts) != 6 or len(w_parts) != 6:
            return trained == wanted
        # commodity, state, district, variety, grade: exact (case-insensitive)
        for i in (0, 1, 2, 4, 5):
            if t_parts[i].strip().lower() != w_parts[i].strip().lower():
                return False
        # market: normalized comparison
        return (_normalize_market_name(t_parts[3])
                == _normalize_market_name(w_parts[3]))

    def _dataset(self, ident: SeriesIdentifier) -> pd.DataFrame:
        # SOURCE SEPARATION: the model's inference dataset is built from the
        # SAME source the artifacts were trained on. Other sources (e.g.
        # data.gov.in current-era rows) are never concatenated into it.
        cfg = SeriesConfig(key=ident.key(), target="modal_price",
                           source=self.model_source)
        try:
            return build_dataset(cfg, db_path=self.db_path,
                                 gap_cfg=self.gap_cfg)
        except ValueError as ex:
            if "No canonical observations" in str(ex):
                raise ValueError(
                    f"No observations from model source "
                    f"{self.model_source!r} for series {ident.label()} in "
                    f"{self.db_path!r}; cannot build an inference dataset. "
                    "Refusing to forecast from an absent model source.") from ex
            raise

    def _freshness(
        self,
        ident: SeriesIdentifier,
        source: Optional[str] = None,
    ) -> Freshness:
        """Model training as-of vs latest available data, across ALL sources.

        Read-only metadata scan: nothing here feeds features. Sources are
        reported separately and never merged. Market identity uses the same
        normalization as the pipeline's market resolver, so a physical market
        reported under a slightly different spelling (e.g. CEDA "Pune Pimpri"
        vs data.gov.in "Pune(Pimpri) Apmc" -> both "pune pimpri") is still
        detected as the same series for staleness purposes -- without ever
        combining their observations.
        """
        reference_source = source or self.model_source
        norm_market = _normalize_market_name(ident.market)
        con = duckdb.connect(self.db_path, read_only=True)
        try:
            rows = con.execute("""
                SELECT arrival_date, source, market
                FROM daily_mandi_prices
                WHERE LOWER(commodity) = LOWER(?)
                  AND LOWER(state) = LOWER(?)
                  AND LOWER(district) = LOWER(?)
            """, [ident.commodity, ident.state, ident.district]).df()
        finally:
            con.close()
        if rows.empty:
            raise ValueError(
                f"No canonical observations for series {ident.label()} in "
                f"{self.db_path!r}; cannot assess freshness or forecast.")
        # Match the requested series by NORMALIZED market identity.
        rows = rows[
            rows["market"].map(_normalize_market_name) == norm_market].copy()
        if rows.empty:
            raise ValueError(
                f"No canonical observations for series {ident.label()} in "
                f"{self.db_path!r} (normalized market {norm_market!r}); "
                "cannot assess freshness or forecast.")
        rows["source"] = rows["source"].astype(str)
        per_source = (rows.groupby("source")["arrival_date"].max()
                      .reset_index(name="max_date"))
        model_rows = per_source[
            per_source["source"].str.contains(
                reference_source,
                case=False,
                na=False,
            )
        ]
        if model_rows.empty:
            raise ValueError(
                f"No observations from model source {reference_source!r} "
                f"for series {ident.label()}; the trained artifacts have no "
                "matching historical series in the database.")
        model_as_of = pd.Timestamp(model_rows["max_date"].max())
        latest_idx = rows["arrival_date"].idxmax()
        latest_date = pd.Timestamp(rows.loc[latest_idx, "arrival_date"])
        latest_source = str(rows.loc[latest_idx, "source"])
        latest_market_spelling = str(rows.loc[latest_idx, "market"])
        staleness = int((latest_date - model_as_of).days)
        is_current = staleness <= self.max_staleness_days
        warnings: List[str] = []
        if not is_current:
            warnings.append(
                f"Stale inference state: model series (source="
                f"{reference_source}) ends {model_as_of.date()} but "
                f"latest available market data is {latest_date.date()} "
                f"from {latest_source!r} ({staleness} days newer). The "
                "forecast is NOT a current-conditions forecast; it reflects "
                "the model's training era only.")
            if latest_source != model_rows["source"].iloc[0]:
                warnings.append(
                    "The newer observations come from a DIFFERENT source; "
                    "they were deliberately NOT merged into the model "
                    "dataset (no overlap-based calibration exists).")
            if _normalize_market_name(latest_market_spelling) == norm_market \
                    and str(latest_market_spelling) != ident.market:
                warnings.append(
                    f"The newer observations are stored under market "
                    f"{latest_market_spelling!r}, which normalizes to the "
                    f"requested {ident.market!r}; they were matched for "
                    "staleness reporting only, not merged.")
        return Freshness(
            source_used_for_model=str(model_rows["source"].iloc[0]),
            source_used_for_latest_observation=latest_source,
            model_as_of_date=str(model_as_of.date()),
            latest_available_market_data_date=str(latest_date.date()),
            staleness_days=staleness,
            forecast_is_current=is_current,
            inference_state="current" if is_current else "stale",
            sources_in_database=sorted(
                set(per_source["source"].astype(str))),
            max_staleness_days=self.max_staleness_days,
            warnings=warnings)

    def _quality(
        self,
        ident: SeriesIdentifier,
        base: pd.DataFrame,
        source: Optional[str] = None,
    ) -> DataQuality:
        con = duckdb.connect(self.db_path, read_only=True)
        try:
            # Resolve the stored canonical market spelling for the requested
            # (possibly differently-spelled) market, e.g. "Pune Pimpri" ->
            # "Pune(Pimpri)". commodity/state/district stay exact; market is
            # normalized so naming variants resolve to the same series.
            src_cond = ("AND LOWER(source) = LOWER(?)"
                        if source is not None else "")
            src_args = ([source] if source is not None else [])
            candidates = con.execute(f"""
                SELECT DISTINCT market
                FROM daily_mandi_prices
                WHERE LOWER(commodity) = LOWER(?)
                  AND LOWER(state) = LOWER(?)
                  AND LOWER(district) = LOWER(?) {src_cond}
            """, [ident.commodity, ident.state, ident.district] + src_args)\
                .fetchall()
            norm_market = _normalize_market_name(ident.market)
            canonical_market = next(
                (m for (m,) in candidates
                 if _normalize_market_name(m) == norm_market),
                ident.market)

            params = [
                ident.commodity,
                ident.state,
                ident.district,
                canonical_market,
            ]

            quality_sql = _SERIES_QUALITY_SQL

            if source is not None:
                quality_sql = quality_sql.replace(
                    """
    GROUP BY commodity, state, district, market
""",
                    """
    AND LOWER(source) = LOWER(?)
    GROUP BY commodity, state, district, market
""",
                )
                params.append(source)

            df = con.execute(quality_sql, params).df()
        finally:
            con.close()
        if df.empty:
            raise ValueError(
                f"No canonical observations for series {ident.label()}")
        report = assess_series(df.iloc[0])
        st = report.stats
        status_counts = (base["value_status"].value_counts()
                         .astype(int).to_dict())
        last_obs = base.loc[base["value_status"] != "missing", "date"]
        return DataQuality(
            eligible=report.eligible, reasons=report.reasons,
            n_obs=st["n_obs"], first_date=st["first_date"],
            last_date=st["last_date"], span_days=st["span_days"],
            obs_days=st["obs_days"], gap_pct=st["gap_pct"],
            modal_coverage_pct=st["modal_coverage_pct"],
            modal_imputed=st["modal_imputed"],
            arrival_coverage_pct=st["arrival_coverage_pct"],
            sources=str(st["sources"]),
            price_unit=df.iloc[0]["price_unit"],
            quantity_unit=df.iloc[0]["quantity_unit"],
            dataset_value_status=status_counts,
            dataset_rows=int(len(base)),
            dataset_last_date=(str(pd.Timestamp(last_obs.iloc[-1]).date())
                               if len(last_obs) else None),
        )


    # ------------------------------------------------------------ public API
    def price_forecast(self, ident: SeriesIdentifier,
                       horizons: Sequence[int] = (1, 3, 7),
                       include_quality: bool = True) -> ForecastResponse:
        """Serve modal_price forecasts for the requested horizons."""
        base = self._dataset(ident)
        as_of = base["date"].iloc[-1]
        quality = self._quality(ident, base) if include_quality else None
        fresh = self._freshness(ident)
        warnings = list(fresh.warnings)

        points: List[ForecastPoint] = []
        prov: List[Provenance] = []
        calib = self._intervals()
        for h in sorted(set(int(x) for x in horizons)):
            artifact, inc_arr = self._load_artifact(
                self.price_model_fmt, h, "modal_price")
            self._check_series(artifact, ident)
            feats = add_features(base, horizons=[h], include_arrivals=inc_arr)
            pred = float(artifact.predict_matrix(feats.iloc[[-1]])[0])
            lo = hi = None
            method = qs = n_cal = None
            cal = calib.get(h)
            if cal is not None:
                bounds = cal.apply(pred)
                lo, hi = bounds["lower_bound"], bounds["upper_bound"]
                m = cal.metadata()
                method, qs, n_cal = m["interval_method"], m["interval_quantiles"], \
                    m["calibration_sample_size"]
            points.append(ForecastPoint(
                horizon_days=h, target="modal_price",
                as_of_date=str(pd.Timestamp(as_of).date()),
                target_date=str(pd.Timestamp(as_of).date()
                                + pd.Timedelta(days=h)),
                predicted_value=round(pred, 2),
                model_path=self.price_model_fmt.format(h=h),
                lower_bound=lo, upper_bound=hi,
                interval_method=method, interval_quantiles=qs,
                calibration_sample_size=n_cal,
                interval_is_empirical=(cal.interval_is_empirical
                                       if cal else True)))
            prov.append(self._provenance(ident, artifact,
                                         self.price_model_fmt.format(h=h)))
        return ForecastResponse(
            series=ident.key().as_dict(),
            generated_at=pd.Timestamp.now("UTC").isoformat(),
            price_forecasts=points, demand_pressure=None,
            data_quality=quality, provenance=prov,
            freshness=fresh, warnings=warnings)

    def full_outlook(
        self,
        ident: SeriesIdentifier,
        horizons: Sequence[int] = (1, 3, 7),
        include_quality: bool = True,
    ) -> ForecastResponse:
        """Serve the current pressure/market outlook.

        The current API intentionally excludes the legacy price forecast.
        Price forecasting remains available through price_forecast() for
        future reintroduction after that model is refreshed and validated.

        The current outlook uses AGMARKNET-direct data for:
        - Market Demand Pressure
        - current-series freshness
        - data quality

        Pressure artifacts remain market-scoped and series-validated.
        """
        horizons = sorted(set(int(x) for x in horizons))
        h_max = max(horizons)

        # Current API no longer executes the legacy price-forecast path.
        # Keep price_forecast() intact for future use.
        resp = ForecastResponse(
            series=ident.key().as_dict(),
            generated_at=pd.Timestamp.now("UTC").isoformat(),
            price_forecasts=[],
            demand_pressure=None,
            data_quality=None,
            provenance=[],
            freshness=None,
            warnings=[],
        )

        unavailable_reason: Optional[str] = None
        latest_date: Optional[str] = None
        latest_val: Optional[float] = None
        dpi_defined_days = 0
        predicted: Optional[float] = None
        pred_date: Optional[str] = None
        dpi_staleness_days: Optional[int] = None
        dpi_is_current = False

        try:
            # AGMARKNET-direct is the current source of truth for pressure.
            mbase = build_pressure_base(
                self.db_path,
                self.gap_cfg,
                commodity=ident.commodity,
                state=ident.state,
                district=ident.district,
                market=ident.market,
            )

            if include_quality:
                resp.data_quality = self._quality(
                    ident,
                    mbase,
                    source="agmarknet-direct",
                )

            # Freshness is based on the same AGMARKNET-direct source,
            # not the deferred CEDA price-model source.
            resp.freshness = self._freshness(
                ident,
                source="agmarknet-direct",
            )

            dpi_frame = build_demand_pressure(
                mbase,
                variant="log",
            )

            dpi_series = dpi_frame["target"].dropna()
            dpi_defined_days = int(len(dpi_series))

            if len(dpi_series):
                latest_val = _math.exp(
                    float(dpi_series.iloc[-1])
                )

                defined_dates = dpi_frame.loc[
                    dpi_frame["target"].notna(),
                    "date",
                ]

                latest_date = str(
                    pd.Timestamp(
                        defined_dates.iloc[-1]
                    ).date()
                )

                dpi_staleness_days = int(
                    (
                        pd.Timestamp(
                            resp.freshness.latest_available_market_data_date
                        )
                        - pd.Timestamp(latest_date)
                    ).days
                )

                dpi_is_current = (
                    dpi_staleness_days <= self.max_staleness_days
                )

            # Only forecast when a real DPI target exists.
            if latest_date is not None:
                try:
                    # Market-scoped pressure artifact resolution.
                    pressure_path = pressure_artifact_path(
                        os.path.dirname(
                            self.pressure_model_fmt
                        ) or "data",
                        ident.market,
                        h_max,
                        legacy_fmt=self.pressure_model_fmt,
                    )

                    artifact, include_arrivals = self._load_artifact(
                        pressure_path,
                        h_max,
                        "demand-pressure",
                    )

                    # Defense in depth: artifact must belong to this exact series.
                    self._check_series(
                        artifact,
                        ident,
                    )

                    feats = add_features(
                        dpi_frame,
                        horizons=[h_max],
                        include_arrivals=include_arrivals,
                    )

                    if len(feats):
                        log_pred = float(
                            artifact.predict_matrix(
                                feats.iloc[[-1]]
                            )[0]
                        )

                        predicted = round(
                            _math.exp(log_pred),
                            3,
                        )

                        as_of = mbase["date"].iloc[-1]

                        pred_date = str(
                            pd.Timestamp(as_of).date()
                            + pd.Timedelta(days=h_max)
                        )

                        # Provenance now describes the pressure model actually
                        # used by the current API.
                        resp.provenance.append(
                            self._provenance(
                                ident,
                                artifact,
                                pressure_path,
                            )
                        )

                except ModelNotAvailableError as ex:
                    logger.warning(
                        "pressure outlook unavailable: %s",
                        ex,
                    )
                    unavailable_reason = str(ex)

            if predicted is None and dpi_defined_days == 0:
                unavailable_reason = (
                    "no arrival quantity on a definable day; "
                    "pressure cannot be computed without real arrivals"
                )

        except (ValueError, SeriesMismatchError) as ex:
            logger.warning(
                "pressure outlook unavailable: %s",
                ex,
            )
            unavailable_reason = str(ex)

        current_interp = _current_pressure_interpretation(latest_val)
        resp.demand_pressure = DemandPressureOutlook(
            as_of_date=latest_date,
            latest_dpi=(
                round(latest_val, 3)
                if latest_val is not None
                else None
            ),
            interpretation=current_interp,
            current_pressure_category=(
                _current_pressure_category(latest_val)
            ),
            current_pressure_interpretation=current_interp,
            horizon_days=h_max,
            predicted_dpi=predicted,
            predicted_target_date=pred_date,
            dpi_defined_days=dpi_defined_days,
            latest_arrival_date=latest_date,
            dpi_staleness_days=dpi_staleness_days,
            dpi_is_current=dpi_is_current,
            pressure_score=predicted,
            pressure_category=_pressure_category(predicted),
            unavailable_reason=unavailable_reason,
        )

        if latest_date is not None and not dpi_is_current:
            resp.warnings.append(
                f"DPI is stale: latest definable demand-pressure index is "
                f"{latest_date}, {dpi_staleness_days} day(s) behind the "
                "latest available market data."
            )

        return resp

    def _provenance(self, ident: SeriesIdentifier, artifact: Any,
                    model_path: str) -> Provenance:
        imp = artifact.imputation
        return Provenance(
            series_label=ident.label(),
            model_path=model_path,
            artifact_series_label=artifact.series_label,
            horizon_days=artifact.horizon,
            model_params=artifact.config.lgb_params(),
            seed=artifact.config.seed,
            train_time_sec=artifact.train_time_sec,
            split_sizes=dict(artifact.split_sizes),
            imputation=dict(imp.__dict__),
            feature_names=list(artifact.feature_names),
            top_feature_importance=dict(
                sorted(artifact.feature_importance.items(),
                       key=lambda kv: kv[1], reverse=True)[:10]),
            include_arrivals_features=any(
                str(f).startswith("arrival")
                for f in artifact.feature_names))



