"""
Production-facing forecasting service interface.

Provides:

  * deterministic modal-price forecasts using the causal trailing MA3 baseline
  * Market Demand Pressure outlook
  * data quality
  * provenance
  * freshness

Production price forecasting uses MA3 only. It does not load a trained
price-forecasting artifact.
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
from .price_baseline import forecast_moving_average
from .features import add_features
from .model_gbt import load_model
from .readiness import assess_series
from .series import DEFAULT_DB_PATH, SeriesConfig, SeriesKey
from data_collector.market_normalization import normalize_market_name

logger = logging.getLogger(__name__)

# Base directory for market-scoped pressure artifacts.
# pressure_artifacts.pressure_artifact_path() adds the market key and filename.
DEFAULT_PRESSURE_DATA_DIR = "data"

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
      AND LOWER(source) = LOWER(?)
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
@dataclass
class Provenance:
    series_label: str
    model_path: str
    horizon_days: int
    model_params: Dict[str, Any]
    artifact_series_label: Optional[str] = None
    seed: Optional[int] = None
    train_time_sec: Optional[float] = None
    split_sizes: Optional[Dict[str, int]] = None
    imputation: Optional[Dict[str, int]] = None
    feature_names: Optional[List[str]] = None
    top_feature_importance: Optional[Dict[str, float]] = None
    include_arrivals_features: Optional[bool] = None

    def to_dict(self) -> dict:
        return dict(self.__dict__)


@dataclass
class ForecastResponse:
    series: Dict[str, str]
    generated_at: str
    price_forecasts: List[ForecastPoint]
    price_history: List[Dict[str, Any]]
    demand_pressure: Optional[DemandPressureOutlook]
    data_quality: Optional[DataQuality]
    provenance: List[Provenance]
    freshness: Optional[Freshness] = None
    warnings: List[str] = field(default_factory=list)
    price_forecasts_daily: List[ForecastPoint] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "series": self.series,
            "generated_at": self.generated_at,
            "price_forecasts": [
                p.to_dict()
                for p in self.price_forecasts
            ],
            "price_history": list(self.price_history),
            "price_forecasts_daily": [
                p.to_dict()
                for p in self.price_forecasts_daily
            ],
            "demand_pressure": (
                self.demand_pressure.to_dict()
                if self.demand_pressure
                else None
            ),
            "data_quality": (
                self.data_quality.to_dict()
                if self.data_quality
                else None
            ),
            "provenance": [
                p.to_dict()
                for p in self.provenance
            ],
            "freshness": (
                self.freshness.to_dict()
                if self.freshness
                else None
            ),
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
    """Serves price, pressure, freshness, and quality forecasts."""

    def __init__(
                self,
                db_path: str = DEFAULT_DB_PATH,
                pressure_data_dir: str = DEFAULT_PRESSURE_DATA_DIR,
                gap_cfg: Optional[GapConfig] = None,
                max_staleness_days: int = 7,
            ) -> None:
        self.db_path = db_path
        self.pressure_data_dir = pressure_data_dir
        self.gap_cfg = gap_cfg or GapConfig()
        # A model whose inference state is older than this many days relative
        # to the latest available market data is reported as stale.
        self.max_staleness_days = max_staleness_days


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
        compared via normalize_market_name so that spellings like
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
        return (normalize_market_name(t_parts[3])
                == normalize_market_name(w_parts[3]))

    def _dataset(self, ident: SeriesIdentifier) -> pd.DataFrame:
        # The inference dataset is built exclusively from the configured
        # canonical source. Other sources are never concatenated into it.
        cfg = SeriesConfig(
            key=ident.key(),
            target="modal_price",
            source="agmarknet-direct",
        )
        try:
            return build_dataset(cfg, db_path=self.db_path,
                                 gap_cfg=self.gap_cfg)
        except ValueError as ex:
            if "No canonical observations" in str(ex):
                raise ValueError(
                    f"No AGMARKNET-direct observations for series "
                    f"{ident.label()} in {self.db_path!r}; "
                    "cannot build an inference dataset."
                ) from ex
            raise

    def _freshness(
        self,
        ident: SeriesIdentifier,
    ) -> Freshness:
        """Calculate freshness from AGMARKNET-direct data only."""
        norm_market = normalize_market_name(ident.market)

        con = duckdb.connect(
            self.db_path,
            read_only=True,
        )

        try:
            rows = con.execute(
                """
                SELECT arrival_date, market
                FROM daily_mandi_prices
                WHERE LOWER(commodity) = LOWER(?)
                  AND LOWER(state) = LOWER(?)
                  AND LOWER(district) = LOWER(?)
                  AND LOWER(source) = LOWER(?)
                """,
                [
                    ident.commodity,
                    ident.state,
                    ident.district,
                    "agmarknet-direct",
                ],
            ).df()
        finally:
            con.close()

        if rows.empty:
            raise ValueError(
                f"No AGMARKNET-direct observations for series "
                f"{ident.label()}; cannot assess freshness or forecast."
            )

        rows = rows[
            rows["market"].map(normalize_market_name) == norm_market
        ].copy()

        if rows.empty:
            raise ValueError(
                f"No AGMARKNET-direct observations for series "
                f"{ident.label()}; cannot assess freshness or forecast."
            )

        latest_date = pd.Timestamp(rows["arrival_date"].max())

        return Freshness(
            source_used_for_model="agmarknet-direct",
            source_used_for_latest_observation="agmarknet-direct",
            model_as_of_date=str(latest_date.date()),
            latest_available_market_data_date=str(latest_date.date()),
            staleness_days=0,
            forecast_is_current=True,
            inference_state="current",
            sources_in_database=["Agmarknet-direct"],
            max_staleness_days=self.max_staleness_days,
            warnings=[],
        )

    def _quality(
        self,
        ident: SeriesIdentifier,
        base: pd.DataFrame,
    ) -> DataQuality:
        con = duckdb.connect(
            self.db_path,
            read_only=True,
        )

        try:
            candidates = con.execute(
                """
                SELECT DISTINCT market
                FROM daily_mandi_prices
                WHERE LOWER(commodity) = LOWER(?)
                  AND LOWER(state) = LOWER(?)
                  AND LOWER(district) = LOWER(?)
                  AND LOWER(source) = LOWER(?)
                """,
                [
                    ident.commodity,
                    ident.state,
                    ident.district,
                    "agmarknet-direct",
                ],
            ).fetchall()

            norm_market = normalize_market_name(ident.market)
            canonical_market = next(
                (
                    m
                    for (m,) in candidates
                    if normalize_market_name(m) == norm_market
                ),
                ident.market,
            )

            params = [
                ident.commodity,
                ident.state,
                ident.district,
                canonical_market,
                "agmarknet-direct",
            ]

            df = con.execute(
                _SERIES_QUALITY_SQL,
                params,
            ).df()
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
    def _price_points(self, ident, base, horizons, include_intermediate=False):
        requested_horizons = sorted(
            set(int(x) for x in horizons)
        )

        if not requested_horizons:
            raise ValueError(
                "at least one price forecast horizon is required"
            )

        max_horizon = max(requested_horizons)

        observed_frame = base.loc[
            (base["value_status"] == "observed")
            & base["modal_price"].notna(),
            ["date", "modal_price"],
        ]

        observed = (
            observed_frame["modal_price"]
            .astype(float)
            .tolist()
        )

        if len(observed) < 3:
            raise ValueError(
                "At least 3 observed modal-price values are required "
                "for deterministic MA3 forecasting."
            )

        price_history = [
            {
                "date": str(pd.Timestamp(row["date"]).date()),
                "price": round(float(row["modal_price"]), 2),
            }
            for _, row in observed_frame.tail(4).iterrows()
        ]

        as_of = pd.Timestamp(base["date"].iloc[-1])
        as_of_str = str(as_of.date())

        points = []
        prov = []

        rolling_values = list(observed)

        for h in range(1, max_horizon + 1):
            predicted = round(
                sum(rolling_values[-3:]) / 3.0,
                2,
            )

            rolling_values.append(predicted)

            target_date = (
                as_of + pd.Timedelta(days=h)
            ).date()

            points.append(
                ForecastPoint(
                    horizon_days=h,
                    target="modal_price",
                    as_of_date=as_of_str,
                    target_date=str(target_date),
                    predicted_value=predicted,
                    model_path="deterministic:MA3",
                    lower_bound=None,
                    upper_bound=None,
                    interval_method=None,
                    interval_quantiles=None,
                    calibration_sample_size=None,
                    interval_is_empirical=False,
                )
            )

            prov.append(
                Provenance(
                    series_label=ident.label(),
                    model_path="deterministic:MA3",
                    artifact_series_label=ident.label(),
                    horizon_days=h,
                    model_params={
                        "method": "trailing_moving_average",
                        "window_days": 3,
                        "recursive": True,
                        "arrival_features": False,
                    },
                    seed=42,
                    train_time_sec=0.0,
                    split_sizes={
                        "train": 0,
                        "validation": 0,
                        "test": 0,
                    },
                    imputation={
                        "price_imputed": 0,
                        "arrival_imputed": 0,
                    },
                    feature_names=[
                        "modal_price_observed_history"
                    ],
                    top_feature_importance={},
                    include_arrivals_features=False,
                )
            )

        if include_intermediate:
            selected_points = points
            selected_prov = prov
        else:
            requested = set(requested_horizons)

            selected_indices = [
                index
                for index, point in enumerate(points)
                if point.horizon_days in requested
            ]

            selected_points = [
                points[index]
                for index in selected_indices
            ]

            selected_prov = [
                prov[index]
                for index in selected_indices
            ]

        return (
            selected_points,
            selected_prov,
            price_history,
        )

    def price_forecast(self, ident: SeriesIdentifier,
                       horizons: Sequence[int] = (1, 3, 7),
                       include_quality: bool = True) -> ForecastResponse:
        """Serve deterministic AGMARKNET-direct MA3 modal-price forecasts."""
        base = self._dataset(ident)
        quality = self._quality(ident, base) if include_quality else None
        fresh = self._freshness(ident)
        warnings = list(fresh.warnings)
        points, prov, price_history = self._price_points(
            ident, base, horizons
        )
        return ForecastResponse(
            series=ident.key().as_dict(),
            generated_at=pd.Timestamp.now("UTC").isoformat(),
            price_forecasts=points,
            price_history=price_history,
            price_forecasts_daily=[],
            demand_pressure=None,
            data_quality=quality,
            provenance=prov,
            freshness=fresh,
            warnings=warnings,
        )

    def full_outlook(
        self,
        ident: SeriesIdentifier,
        horizons: Sequence[int] = (1, 3, 7),
        include_quality: bool = True,
        include_intermediate=True
    ) -> ForecastResponse:
        """Serve the full market outlook: price + pressure + freshness.

        AGMARKNET-direct is the source of truth for:
        - modal_price forecasts using the deterministic causal MA3 baseline
        - Market Demand Pressure
        - current-series freshness and data quality

        Pressure forecasting continues to use its validated market-scoped model.
        Current-pressure fields describe the latest observed condition;
        forecast fields describe the forecast.
        """
        horizons = sorted(set(int(x) for x in horizons))
        h_max = max(horizons)

        resp = ForecastResponse(
            series=ident.key().as_dict(),
            generated_at=pd.Timestamp.now("UTC").isoformat(),
            price_forecasts=[],
            price_history=[],
            price_forecasts_daily=[],
            demand_pressure=None,
            data_quality=None,
            provenance=[],
            freshness=None,
            warnings=[],
        )

        # Deterministic AGMARKNET-direct modal-price forecasts.
        try:
            pbase = self._dataset(ident)
            daily_points, daily_prov, price_history = self._price_points(
                ident,
                pbase,
                horizons,
                include_intermediate=include_intermediate,
            )

            requested = set(horizons)
            resp.price_forecasts = [
                point
                for point in daily_points
                if point.horizon_days in requested
            ]
            resp.price_forecasts_daily = daily_points
            resp.price_history = price_history
            resp.provenance.extend(daily_prov)
        except ValueError as ex:
            logger.warning("price forecasts unavailable for %s: %s",
                           ident.label(), ex)
            resp.warnings.append(f"price_forecasts unavailable: {ex}")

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
                )

            # Freshness is based on the same AGMARKNET-direct source.
            resp.freshness = self._freshness(
                ident,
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
                        self.pressure_data_dir,
                        ident.market,
                        h_max,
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



