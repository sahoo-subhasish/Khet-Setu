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
     "demand_pressure":{...},"data_quality":{...},
     "freshness":{...},"warnings":[...]}
* Every DPI object carries the explicit proxy disclaimer (never a measured
  demand claim). Stale/current metadata is always preserved.
* On failure we print {"success":false,"error":{"code":...,"message":...}}
  and exit non-zero. Nothing but JSON is written to stdout (logs go to stderr).

Run:  python forecast_service_cli.py < request.json
"""

from __future__ import annotations

import json
import os
import sys

# Make the forecasting package importable regardless of the caller's CWD.
_DIR = os.path.dirname(os.path.abspath(__file__))
if _DIR not in sys.path:
    sys.path.insert(0, _DIR)

from forecasting.dataset import GapConfig  # noqa: E402
from forecasting.service import (  # noqa: E402
    ForecastService,
    ModelNotAvailableError,
    SeriesIdentifier,
    SeriesMismatchError,
)

DB_PATH = os.path.join(_DIR, "data", "mandi_data.duckdb")
PRICE_MODEL_FMT = os.path.join(_DIR, "data", "_gbt_h{h}.joblib")
DPI_MODEL_FMT = os.path.join(_DIR, "data", "_gbt_dpi_h{h}.joblib")
PRESSURE_MODEL_FMT = os.path.join(
    _DIR, "data", "_gbt_pressure_h{h}.joblib"
)
INTERVAL_CALIBRATION_PATH = os.path.join(
    _DIR, "data", "price_interval_calibration.json")
DEFAULT_HORIZONS = [1, 3, 7]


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

    payload["success"] = True
    return _respond(payload)


if __name__ == "__main__":
    raise SystemExit(main())