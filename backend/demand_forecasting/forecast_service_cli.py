"""
Thin JSON CLI adapter over forecasting.service.ForecastService.

Two operations are supported:

    {"mode": "forecast", ...}
        Runs the forecasting pipeline only. NEVER calls Gemini.

    {"mode": "summary", "summary_input": {...}, "lang": "english"}
        Runs the optional Gemini summarizer only.

This separation is intentional: /api/forecast must never wait for the LLM.
"""

from __future__ import annotations

import json
import logging
import os
import sys
from typing import Any, Optional

_DIR = os.path.dirname(os.path.abspath(__file__))
if _DIR not in sys.path:
    sys.path.insert(0, _DIR)

from forecasting.arrival_outlook import build_arrival_outlook  # noqa: E402
from forecasting.adaptive_forecasting import AdaptiveForecaster  # noqa: E402
from forecasting.dataset import GapConfig, build_dataset  # noqa: E402
from forecasting.series import SeriesConfig, SeriesKey  # noqa: E402
from forecasting.service import (  # noqa: E402
    ForecastService,
    ModelNotAvailableError,
    SeriesIdentifier,
    SeriesMismatchError,
)

logger = logging.getLogger(__name__)

DB_PATH = os.path.join(
    _DIR,
    "data",
    "mandi_data.duckdb",
)

PRESSURE_DATA_DIR = os.path.join(
    _DIR,
    "data",
)

DEFAULT_HORIZONS = [1, 3, 7]

# Gemini is intentionally used only by the separate summary operation.
SUMMARIZER_TIMEOUT_SECONDS = 20.0


def _respond(
    obj: dict[str, Any],
    code: int = 0,
) -> int:
    json.dump(
        obj,
        sys.stdout,
        default=str,
    )
    sys.stdout.write("\n")
    sys.stdout.flush()
    return code


def _failure(
    code: str,
    message: str,
) -> int:
    return _respond(
        {
            "success": False,
            "error": {
                "code": code,
                "message": message,
            },
        },
        code=1,
    )


def _build_service() -> ForecastService:
    return ForecastService(
        db_path=DB_PATH,
        pressure_data_dir=PRESSURE_DATA_DIR,
        gap_cfg=GapConfig(),
    )


def _parse_request(raw: str) -> dict[str, Any]:
    try:
        data = json.loads(raw)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(
            f"Invalid JSON request: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise ValueError(
            "Request must be a JSON object."
        )

    return data


def _parse_forecast_request(
    data: dict[str, Any],
) -> tuple[dict[str, Any], list[int]]:
    for field in (
        "commodity",
        "state",
        "district",
        "market",
    ):
        if not data.get(field):
            raise ValueError(
                f"Missing required field: {field!r}"
            )

    raw_horizons = data.get(
        "horizons",
        DEFAULT_HORIZONS,
    )

    if isinstance(
        raw_horizons,
        (int, str),
    ):
        raise ValueError(
            "horizons must be a list of integers"
        )

    if not isinstance(
        raw_horizons,
        (list, tuple),
    ):
        raise ValueError(
            "horizons must be a list of integers"
        )

    try:
        horizons = [
            int(h)
            for h in raw_horizons
        ]
    except (TypeError, ValueError) as exc:
        raise ValueError(
            "horizons must contain integers"
        ) from exc

    if (
        not horizons
        or any(h < 1 for h in horizons)
    ):
        raise ValueError(
            "horizons must be non-empty positive integers"
        )

    return data, horizons


def _build_summary_input(
    payload: dict[str, Any],
    data: dict[str, Any],
    horizons: list[int],
) -> dict[str, Any]:
    """
    Build the exact compact context supplied to Gemini.

    Numeric DPI/pressure values are deliberately excluded.
    """
    dp = payload.get(
        "demand_pressure"
    ) or {}

    arrival = payload.get(
        "arrival_forecast"
    ) or {}

    forecast_rows = (
        arrival.get("forecast")
        if isinstance(arrival, dict)
        else None
    )

    forecast_rows = (
        forecast_rows
        if isinstance(forecast_rows, list)
        else []
    )

    expected_tomorrow = (
        forecast_rows[0]
        if forecast_rows
        else None
    )

    latest_observed = (
        arrival.get("latest_observed")
        if isinstance(arrival, dict)
        else None
    )

    direction = (
        arrival.get("direction")
        if isinstance(arrival, dict)
        else None
    )

    return {
        "commodity": data.get(
            "commodity"
        ),
        "market": data.get(
            "market"
        ),
        "forecast_horizon_days": max(
            horizons
        ),
        "current_conditions": {
            "pressure_category": dp.get(
                "current_pressure_category"
            ),
            "interpretation": dp.get(
                "current_pressure_interpretation"
            ) or dp.get(
                "interpretation"
            ),
            "as_of_date": dp.get(
                "as_of_date"
            ),
        },
        "forecast": {
            "pressure_category": dp.get(
                "pressure_category"
            ),
            "target_date": dp.get(
                "predicted_target_date"
            ),
        },
        "arrivals": {
            "latest_observed": latest_observed,
            "expected_tomorrow": expected_tomorrow,
            "direction": direction,
        },
        "data_freshness": {
            "latest_arrival_date": dp.get(
                "latest_arrival_date"
            ),
            "staleness_days": dp.get(
                "dpi_staleness_days"
            ),
            "is_current": dp.get(
                "dpi_is_current"
            ),
        },
    }


def _fallback_summary(payload: dict[str, Any]) -> str:
    dp_raw = payload.get("demand_pressure")
    dp: dict[str, Any] = dp_raw if isinstance(dp_raw, dict) else {}

    arrival_raw = payload.get("arrival_forecast")
    arrival: dict[str, Any] = (
        arrival_raw if isinstance(arrival_raw, dict) else {}
    )

    current_raw = dp.get("current_pressure_category")
    future_raw = dp.get("pressure_category")
    direction_raw = arrival.get("direction")

    current = current_raw if isinstance(current_raw, str) else ""
    future = future_raw if isinstance(future_raw, str) else ""
    direction = direction_raw if isinstance(direction_raw, str) else ""

    current_text = {
        "HIGH": "Current market pressure is high.",
        "LOW": "Current market pressure is low.",
        "NORMAL": "Current market pressure is normal.",
    }.get(
        current,
        "Current market pressure is unavailable.",
    )

    future_text = {
        "HIGH": "The pressure forecast indicates higher pressure ahead.",
        "LOW": "The pressure forecast indicates lower pressure ahead.",
        "NORMAL": "The pressure forecast indicates pressure staying around normal levels.",
    }.get(
        future,
        "The pressure forecast is unavailable.",
    )

    arrival_text = {
        "increasing": "Market arrivals are expected to increase.",
        "decreasing": "Market arrivals are expected to decrease.",
        "stable": "Market arrivals are expected to remain broadly stable.",
    }.get(
        direction,
        "The arrival outlook is unavailable.",
    )

    return (
        f"{current_text} "
        f"{future_text} "
        f"{arrival_text}"
    )


def _run_summary(
    data: dict[str, Any],
) -> int:
    """
    Execute ONLY the Gemini summarizer.

    No DuckDB access and no forecasting computation happen here.
    """
    summary_input = data.get(
        "summary_input"
    )

    if not isinstance(
        summary_input,
        dict,
    ):
        raise ValueError(
            "summary_input must be a JSON object."
        )

    lang = (
        data.get("lang")
        or data.get("language")
        or "english"
    )

    # Lazy import is intentional:
    # forecast mode never even imports the Gemini stack.
    from summarizer import (
        summarize_market_pressure,
    )

    try:
        summary = summarize_market_pressure(
            summary_input,
            lang=lang,
            timeout_seconds=SUMMARIZER_TIMEOUT_SECONDS,
        )
    except TimeoutError:
        return _respond(
            {
                "success": False,
                "error": {
                    "code": "SUMMARY_TIMEOUT",
                    "message": "AI summary timed out.",
                },
            },
            code=1,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "Gemini summarizer failed: %s",
            exc,
        )
        return _respond(
            {
                "success": False,
                "error": {
                    "code": "SUMMARY_UNAVAILABLE",
                    "message": "AI summary unavailable.",
                },
            },
            code=1,
        )

    if (
        not isinstance(
            summary,
            str,
        )
        or not summary.strip()
    ):
        return _respond(
            {
                "success": False,
                "error": {
                    "code": "SUMMARY_UNAVAILABLE",
                    "message": "AI summary returned no usable text.",
                },
            },
            code=1,
        )

    return _respond(
        {
            "success": True,
            "summary": summary.strip(),
        }
    )


def _run_forecast(
    data: dict[str, Any],
) -> int:
    data, horizons = _parse_forecast_request(
        data
    )

    ident = SeriesIdentifier(
        commodity=data["commodity"],
        state=data["state"],
        district=data["district"],
        market=data["market"],
        variety=data.get(
            "variety",
            "All",
        ),
        grade=data.get(
            "grade",
            "All",
        ),
    )

    try:
        service = _build_service()
    except Exception as exc:  # noqa: BLE001
        return _failure(
            "SERVICE_UNAVAILABLE",
            (
                "Forecasting service could not "
                f"be initialised: {exc}"
            ),
        )

    try:
        result = service.full_outlook(
            ident,
            horizons=horizons,
        )

        payload = result.to_dict()

    except SeriesMismatchError as exc:
        return _failure(
            "SERIES_MISMATCH",
            str(exc),
        )

    except ModelNotAvailableError as exc:
        return _failure(
            "MODEL_NOT_AVAILABLE",
            str(exc),
        )

    except ValueError as exc:
        return _failure(
            "NO_DATA",
            str(exc),
        )

    except FileNotFoundError as exc:
        return _failure(
            "MODEL_NOT_AVAILABLE",
            str(exc),
        )

    except Exception as exc:  # noqa: BLE001
        logger.exception(
            "Unexpected forecasting error"
        )

        return _failure(
            "SERVICE_ERROR",
            (
                "Unexpected forecasting error: "
                f"{exc}"
            ),
        )

    # This endpoint is deliberately summary-free.
    payload["summary"] = None

    # Adaptive arrival forecasting is deterministic and does not involve Gemini.
    # If the adaptive layer cannot build a dataset, retain the legacy arrival
    # outlook as a final non-ML safety net.
    try:
        arrival_cfg = SeriesConfig(
            key=SeriesKey(
                commodity=ident.commodity,
                state=ident.state,
                district=ident.district,
                market=ident.market,
                variety=ident.variety,
                grade=ident.grade,
            ),
            target="arrival_quantity",
            horizons=horizons,
        )
        arrival_base = build_dataset(
            arrival_cfg,
            db_path=DB_PATH,
            gap_cfg=GapConfig(),
        )
        adaptive = AdaptiveForecaster(
            os.path.join(os.path.dirname(DB_PATH), "adaptive_forecasting"),
        )

        # The UI chart displays a complete daily forecast path. The API still
        # receives coarse horizon choices (for example [1, 3, 7]), so build
        # all daily adaptive horizons up to the largest requested horizon.
        max_horizon = max(horizons)
        adaptive_horizons = list(range(1, max_horizon + 1))
        arrival_items = adaptive.forecast(
            arrival_base,
            series_label=ident.label(),
            target="arrival_quantity",
            horizons=adaptive_horizons,
        )
        forecast_values = [
            float(item["predicted_value"])
            for item in arrival_items
            if item.get("predicted_value") is not None
        ]

        arrival_direction = "stable"

        if forecast_values and forecast_values[0] > 0:
            relative_change = (
                forecast_values[-1] - forecast_values[0]
            ) / forecast_values[0]

            if relative_change > 0.05:
                arrival_direction = "increasing"
            elif relative_change < -0.05:
                arrival_direction = "decreasing"

        # Only show actual observed arrivals in the four historical chart
        # slots; short-gap filled values are deliberately not presented as
        # observations.
        observed_arrivals = arrival_base.loc[
            arrival_base["value_status"] == "observed",
            ["date", "target"],
        ].tail(4)

        latest_observed_row = observed_arrivals.iloc[-1]

        payload["arrival_forecast"] = {
            "method": "adaptive",
            "latest_observed": {
                "date": str(latest_observed_row["date"].date()),
                "quantity": float(latest_observed_row["target"]),
            },
            "historical": [
                {
                    "date": str(row["date"].date()),
                    "quantity": float(row["target"]),
                }
                for _, row in observed_arrivals.iterrows()
            ],
            "forecast": [
                {
                    "date": item["target_date"],
                    "expected_quantity": round(max(0.0, item["predicted_value"]), 1),
                    "horizon_days": item["horizon_days"],
                    "model": item["model"],
                    "mae": item["mae"],
                }
                for item in arrival_items
            ],
            "direction": arrival_direction,
            "horizon_days": max_horizon,
        }
    except Exception as exc:  # noqa: BLE001
        logger.warning("adaptive arrival forecast failed; using legacy fallback: %s", exc)
        try:
            payload["arrival_forecast"] = build_arrival_outlook(
                DB_PATH,
                commodity=ident.commodity,
                state=ident.state,
                district=ident.district,
                market=ident.market,
                horizon_days=max(horizons),
            )
        except Exception as fallback_exc:  # noqa: BLE001
            logger.warning("arrival fallback failed: %s", fallback_exc)
            payload["arrival_forecast"] = None

    return _respond(
        payload
    )


def main() -> int:
    try:
        raw = sys.stdin.read()
        data = _parse_request(raw)
    except ValueError as exc:
        return _failure(
            "INVALID_REQUEST",
            str(exc),
        )

    mode = str(
        data.get(
            "mode",
            "forecast",
        )
    ).strip().lower()

    if mode == "summary":
        return _run_summary(data)

    if mode == "forecast":
        return _run_forecast(data)

    return _failure(
        "INVALID_REQUEST",
        (
            "Unsupported mode. "
            "Expected 'forecast' or 'summary'."
        ),
    )


if __name__ == "__main__":
    raise SystemExit(
        main()
    )