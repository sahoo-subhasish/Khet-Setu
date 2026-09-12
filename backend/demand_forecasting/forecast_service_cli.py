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
    {"success":true,"series":{...},"price_forecasts":[...],
     "demand_pressure":{...},"arrival_forecast":{...}|null,
     "summary":str|null,"data_quality":{...},"freshness":{...},
     "warnings":[...]}
  price_forecasts contains deterministic AGMARKNET-direct
  modal-price forecasts produced by the causal trailing MA3 baseline.
  No trained price artifact is required.
* Every DPI object carries the explicit proxy disclaimer (never a measured
  demand claim). Stale/current metadata is always preserved.
* On failure we print {"success":false,"error":{"code":...,"message":...}}
  and exit non-zero. Nothing but JSON is written to stdout (logs go to stderr).

Run:  python forecast_service_cli.py < request.json
"""

from __future__ import annotations

import json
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
PRESSURE_DATA_DIR = os.path.join(
    _DIR, "data"
)

# The price AND pressure pipelines are trained/validated on
# AGMARKNET-direct data only.
DEFAULT_HORIZONS = [1, 3, 7]
# Hard ceiling on the farmer-summarizer LLM call. The summarizer enforces a
# thread-based timeout; if it is exceeded, the forecast still returns with
# summary=null (never blocks the /api/forecast request indefinitely).
SUMMARIZER_TIMEOUT_SECONDS = 2.5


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
        pressure_data_dir=PRESSURE_DATA_DIR,
        gap_cfg=GapConfig(),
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

    # Current pressure comes from the explicit current-pressure fields; the
    # forecast category stays separate. No numeric DPI values are exposed.
    return {
        "commodity": data.get("commodity"),
        "market": data.get("market"),
        "forecast_horizon_days": max(horizons),
        "current_conditions": {
            "pressure_category": dp.current_pressure_category,
            "interpretation": dp.current_pressure_interpretation,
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


def _fallback_summary(payload: dict, data: dict, horizons: list,
                     arrival_outlook: Optional[dict]) -> str:
    """Deterministic farmer-facing summary used when the optional AI summary
    is unavailable. It contains no explanation of the AI failure and uses
    only values already present in the forecast payload."""
    dp = payload.get("demand_pressure") or {}
    current = dp.get("current_pressure_category")
    future = dp.get("pressure_category")
    direction = (arrival_outlook or {}).get("direction")

    current_text = {
        "HIGH": "Current market pressure is high.",
        "LOW": "Current market pressure is low.",
        "NORMAL": "Current market pressure is normal.",
    }.get(current, "Current market pressure is unavailable.")

    future_text = {
        "HIGH": "The pressure forecast indicates higher pressure ahead.",
        "LOW": "The pressure forecast indicates lower pressure ahead.",
        "NORMAL": "The pressure forecast indicates pressure staying around normal levels.",
    }.get(future, "The pressure forecast is unavailable.")

    arrival_text = {
        "increasing": "Market arrivals are expected to increase.",
        "decreasing": "Market arrivals are expected to decrease.",
        "stable": "Market arrivals are expected to remain broadly stable.",
    }.get(direction, "The arrival outlook is unavailable.")

    target_date = dp.get("predicted_target_date")
    if target_date:
        future_text = future_text.rstrip(".") + f" for {target_date}."

    return f"{current_text} {future_text} {arrival_text}"


def _attach_summary(
    payload: dict,
    data: dict,
    horizons: list,
    arrival_outlook: Optional[dict],
) -> None:
    """Attach the optional AI-generated farmer-facing summary.

    The summary is an enhancement, not a dependency of the forecast.
    If the summarizer fails or times out, summary remains None so the
    frontend can provide its deterministic fallback without exposing
    the reason for the AI failure.
    """
    dp_dict = payload.get("demand_pressure")

    if not dp_dict:
        payload["summary"] = None
        return

    dp = DemandPressureOutlook(
        **{
            k: v
            for k, v in dp_dict.items()
            if k in DemandPressureOutlook.__dataclass_fields__
        }
    )

    summary_input = _build_summary_input(
        dp,
        data,
        horizons,
        arrival_outlook,
    )

    lang = (
        data.get("lang")
        or data.get("language")
        or "english"
    )

    try:
        summary = summarize_market_pressure(
            summary_input,
            lang=lang,
            timeout_seconds=SUMMARIZER_TIMEOUT_SECONDS,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "summarizer failed: %s",
            exc,
        )
        payload["summary"] = None
        return

    if (
        not isinstance(summary, str)
        or not summary.strip()
    ):
        payload["summary"] = None
        return

    payload["summary"] = summary.strip()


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

    # price_forecasts (deterministic AGMARKNET-direct MA3 forecasts)
    # now REMAINS in the payload as served by full_outlook(): a list of
    # per-horizon points for markets with series-scoped validated
    # artifacts, or [] with a warning otherwise. Never fabricated.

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