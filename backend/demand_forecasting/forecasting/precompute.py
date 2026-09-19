"""Precompute adaptive price and arrival selections for production series.

This module prepares the adaptive registry and final GBT artifacts ahead of
HTTP/UI requests. It does not generate Gemini summaries and it does not
modify the canonical market database.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, Sequence

from .adaptive_forecasting import AdaptiveForecaster
from .dataset import GapConfig, build_dataset
from .series import DEFAULT_DB_PATH, SeriesConfig, SeriesKey

# The UI's 7-day chart needs a complete daily path.
DEFAULT_PRECOMPUTE_HORIZONS = tuple(range(1, 8))


def precompute_series(
    commodity: str,
    state: str,
    district: str,
    market: str,
    *,
    variety: str = "All",
    grade: str = "All",
    db_path: str = DEFAULT_DB_PATH,
    registry_dir: str | None = None,
    gap_cfg: GapConfig | None = None,
    horizons: Sequence[int] = DEFAULT_PRECOMPUTE_HORIZONS,
) -> Dict[str, Any]:
    """Prepare adaptive selections for one production series.

    For both modal price and arrival quantity, evaluates horizons 1..7.
    Existing matching fingerprints are reused automatically. A changed
    fingerprint causes the existing AdaptiveForecaster to re-evaluate the
    four candidates and persist the new selection.
    """
    key = SeriesKey(
        commodity=commodity,
        state=state,
        district=district,
        market=market,
        variety=variety,
        grade=grade,
    )

    cfg = gap_cfg or GapConfig()

    prepared_horizons = sorted(
        {int(h) for h in horizons}
    )

    if (
        not prepared_horizons
        or any(h < 1 for h in prepared_horizons)
    ):
        raise ValueError(
            "precompute horizons must be positive integers"
        )

    if registry_dir is None:
        registry_path = (
            Path(db_path).resolve().parent
            / "adaptive_forecasting"
        )
    else:
        registry_path = Path(registry_dir)

    forecaster = AdaptiveForecaster(
        str(registry_path),
        gap_method=cfg.method,
        short_gap_max=cfg.short_gap_max,
    )

    report: Dict[str, Any] = {
        "series_label": key.label(),
        "horizons": prepared_horizons,
        "status": "SUCCESS",
        "targets": {},
        "errors": [],
    }

    for target in (
        "modal_price",
        "arrival_quantity",
    ):
        try:
            dataset = build_dataset(
                SeriesConfig(
                    key=key,
                    target=target,
                    horizons=prepared_horizons,
                    source="agmarknet-direct",
                ),
                db_path=db_path,
                gap_cfg=cfg,
            )

            items = forecaster.forecast(
                dataset,
                series_label=key.label(),
                target=target,
                horizons=prepared_horizons,
            )

            report["targets"][target] = {
                "horizons_prepared": len(items),
                "models": {
                    str(item["horizon_days"]): item["model"]
                    for item in items
                },
                "mae": {
                    str(item["horizon_days"]): item["mae"]
                    for item in items
                },
                "evaluated_models": {
                    str(item["horizon_days"]):
                        item["evaluated_models"]
                    for item in items
                },
                "n_eval": {
                    str(item["horizon_days"]):
                        item["n_eval"]
                    for item in items
                },
            }

        except Exception as exc:  # noqa: BLE001
            report["status"] = "PARTIAL"
            report["errors"].append(
                {
                    "target": target,
                    "error": str(exc),
                }
            )

    return report