"""Thin JSON CLI adapter over ``forecasting.service.ForecastService``.

This is the ONLY Python entry point the Khet-Setu Express backend calls. It
keeps all forecasting/ML logic inside ``backend/demand_forecasting`` and lets
Node stay a thin HTTP layer.

Protocol
---------
* Request : a single JSON object on **stdin**, e.g.:
    {"commodity":"Onion","state":"Maharashtra","district":"Pune",
     "market":"Pune Pimpri","horizons":[1,7]}
* Response: a single JSON object on **stdout**:
    {"success":true,"series":{...},"demand_pressure":{...},
     "arrival_forecast":{...}|null,"summary":str|null,
     "data_quality":{...},"freshness":{...},"warnings":[...]}
  NOTE: price_forecasts was intentionally REMOVED from the current API
  contract (2026-09). Price forecasting is a FUTURE feature that will be
  reintroduced only after the legacy price model is refreshed and
  re-validated. The legacy price-model code remains in the repository.
* Every DPI object carries the explicit proxy disclaimer (never a measured
  demand claim). Stale/current metadata is always preserved.
* On failure we print {"success":false,"error":{"code":...,"message":...}}
  and exit non-zero. Nothing but JSON is written to stdout (logs go to stderr).

Run:  python forecast_service_cli.py < request.json
"""

from __future__ import annotations

import json
import re
import logging
import os
import sys
from typing import Optional

# Make the forecasting package importable regardless of the caller's CWD.
_DIR = os.path.dirname(os.path.abspath(__file__))
if _DIR not in sys.path:
    sys.path.insert(0, _DIR)

from summarizer import summarize_market_pressure  # noqa: E402

from forecasting.arrival_outlook import build_arrival_outlook  # noqa: E402
from forecasting.dataset import GapConfig  # noqa: E402
from forecasting.service import (  # noqa: E402
    DemandPressureOutlook,
    ForecastService,
    ModelNotAvailableError,
    SeriesIdentifier,
    SeriesMismatchError,
)

logger = logging.getLogger(__name__)

DB_PATH = os.path.join(_DIR, "data", "mandi_data.duckdb")
PRICE_MODEL_FMT = os.path.join(_DIR, "data", "_gbt_h{h}.joblib")
DPI_MODEL_FMT = os.path.join(_DIR, "data", "_gbt_dpi_h{h}.joblib")
PRESSURE_MODEL_FMT = os.path.join(
    _DIR, "data", "_gbt_pressure_h{h}.joblib"
)
INTERVAL_CALIBRATION_PATH = os.path.join(
    _DIR, "data", "price_interval_calibration.json")
DEFAULT_HORIZONS = [1, 3, 7]
# Hard ceiling on the farmer-summarizer LLM call. The summarizer enforces a
# thread-based timeout; if it is exceeded, the forecast still returns with
# summary=null (never blocks the /api/forecast request indefinitely).
SUMMARIZER_TIMEOUT_SECONDS = 90.0


def _respond(obj: dict, code: int = 0) -> int:
    json.dump(obj, sys.stdout, default=str)
    sys.stdout.write("\n")
    sys.stdout.flush()
    return code


def _failure(code: str, message: str) -> int:
    return _respond({
        "success": False,
        "error": {"code": code, "message": message},
    }, code=1)


def _build_service() -> ForecastService:
    # Absolute paths so the service works regardless of the process CWD.
    svc = ForecastService(
        db_path=DB_PATH,
        price_model_fmt=PRICE_MODEL_FMT,
        dpi_model_fmt=DPI_MODEL_FMT,
        pressure_model_fmt=PRESSURE_MODEL_FMT,
        gap_cfg=GapConfig(),
        interval_calibration_path=INTERVAL_CALIBRATION_PATH,
    )
    return svc


def _parse_request(raw: str) -> tuple:
    try:
        data = json.loads(raw)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Invalid JSON request: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError("Request must be a JSON object.")
    for field in ("commodity", "state", "district", "market"):
        if not data.get(field):
            raise ValueError(f"Missing required field: {field!r}")
    raw_horizons = data.get("horizons", DEFAULT_HORIZONS)
    if isinstance(raw_horizons, int) or isinstance(raw_horizons, str):
        raise ValueError("horizons must be a list of integers")
    if not isinstance(raw_horizons, (list, tuple)):
        raise ValueError("horizons must be a list of integers")
    horizons = [int(h) for h in raw_horizons]
    if not horizons or any(h < 1 for h in horizons):
        raise ValueError("horizons must be non-empty positive integers")
    return data, horizons


def _build_summary_input(dp: DemandPressureOutlook, data: dict,
                         horizons: list, arrival_outlook: Optional[dict]) -> dict:
    """Build the flat structure the farmer-facing summarizer prompt expects.

    Deliberately contains NO numeric DPI/pressure values and no percentage
    change: the summary must not expose index numbers. Arrival quantities
    (observed and expected) MAY be included per the API contract.
    """
    tomorrow = None
    latest_arrival = None
    arrival_direction = None
    if arrival_outlook:
        latest_arrival = arrival_outlook.get("latest_observed")
        fc = arrival_outlook.get("forecast") or []
        if fc:
            tomorrow = fc[0]
        arrival_direction = arrival_outlook.get("direction")

    # Strip the DPI parenthetical from the interpretation: the farmer
    # summary must never mention DPI values, scores, or thresholds.
    interpretation = re.sub(r"\s*\([^)]*DPI[^)]*\)", "",
                            dp.interpretation or "", flags=re.IGNORECASE).strip()

    return {
        "commodity": data.get("commodity"),
        "market": data.get("market"),
        "forecast_horizon_days": max(horizons),
        "current_conditions": {
            "interpretation": interpretation,
            "as_of_date": dp.as_of_date,
        },
        "forecast": {
            "pressure_category": dp.pressure_category,
            "target_date": dp.predicted_target_date,
        },
        "arrivals": {
            "latest_observed": latest_arrival,
            "expected_tomorrow": tomorrow,
            "direction": arrival_direction,
        },
        "data_freshness": {
            "latest_arrival_date": dp.latest_arrival_date,
            "staleness_days": dp.dpi_staleness_days,
            "is_current": dp.dpi_is_current,
        },
    }


def _attach_summary(payload: dict, data: dict, horizons: list,
                    arrival_outlook: Optional[dict]) -> None:
    """Attach a farmer-friendly summary string to the payload in place.

    The forecasting backend remains the source of truth for all numerical
    values. The summarizer only converts them to natural language. If the
    summarizer fails for any reason (missing key, network error, etc.) we
    set summary to None so the forecast still returns successfully.
    """
    dp_dict = payload.get("demand_pressure")
    if not dp_dict:
        payload["summary"] = None
        return

    dp = DemandPressureOutlook(**{
        k: v for k, v in dp_dict.items()
        if k in DemandPressureOutlook.__dataclass_fields__
    })
    summary_input = _build_summary_input(dp, data, horizons, arrival_outlook)

    lang = data.get("lang") or data.get("language") or "english"

    try:
        summary = summarize_market_pressure(
            summary_input,
            lang=lang,
            timeout_seconds=SUMMARIZER_TIMEOUT_SECONDS,
        )
    except Exception as exc:  # noqa: BLE001 - never fail the forecast on summary
        logger.warning("summarizer failed: %s", exc)
        payload["summary"] = None
        return

    payload["summary"] = summary


def main() -> int:
    try:
        raw = sys.stdin.read()
        data, horizons = _parse_request(raw)
    except ValueError as exc:
        return _failure("INVALID_REQUEST", str(exc))

    ident = SeriesIdentifier(
        commodity=data["commodity"],
        state=data["state"],
        district=data["district"],
        market=data["market"],
        variety=data.get("variety", "All"),
        grade=data.get("grade", "All"),
    )

    try:
        svc = _build_service()
    except Exception as exc:  # noqa: BLE001 - env/import failure
        return _failure("SERVICE_UNAVAILABLE",
                        f"Forecasting service could not be initialised: {exc}")

    try:
        result = svc.full_outlook(ident, horizons=horizons)
        payload = result.to_dict()
    except SeriesMismatchError as exc:
        return _failure("SERIES_MISMATCH", str(exc))
    except ModelNotAvailableError as exc:
        return _failure("MODEL_NOT_AVAILABLE", str(exc))
    except ValueError as exc:
        return _failure("NO_DATA", str(exc))
    except FileNotFoundError as exc:
        return _failure("MODEL_NOT_AVAILABLE", str(exc))
    except Exception as exc:  # noqa: BLE001 - unexpected service error
        return _failure("SERVICE_ERROR", f"Unexpected forecasting error: {exc}")

    # Price forecasting is intentionally removed from the current API
    # contract (deferred until the legacy price model is refreshed and
    # re-validated). Drop the legacy block here rather than deleting the
    # underlying price-model code, which may be reused later.
    payload.pop("price_forecasts", None)

    # Daily expected-arrival outlook (deterministic level+trend+optional
    # weekday heuristic; rigorous accuracy validation deferred).
    # None => unavailable, never zero.
    try:
        arrival_outlook = build_arrival_outlook(
            DB_PATH,
            commodity=ident.commodity,
            state=ident.state,
            district=ident.district,
            market=ident.market,
            horizon_days=max(horizons),
        )
    except Exception as exc:  # noqa: BLE001 - never fail forecast on arrivals
        logger.warning("arrival outlook failed: %s", exc)
        arrival_outlook = None
    payload["arrival_forecast"] = arrival_outlook

    # Attach farmer-friendly summary AFTER the forecast succeeds.
    # A summarizer failure never fails the forecast endpoint.
    _attach_summary(payload, data, horizons, arrival_outlook)

    payload["success"] = True
    return _respond(payload)


if __name__ == "__main__":
    raise SystemExit(main())