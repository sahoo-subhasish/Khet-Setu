"""Production incremental updater for verified AGMARKNET-direct data.

A refresh run can target either one explicit series or all enabled series in
``refresh_targets.json``. The target file stores human-readable commodity,
state, district, and market selections; AGMARKNET identifiers are resolved
dynamically from the official catalog at runtime.

Each series refreshes:
* the current month
* the immediately previous month

Refreshing the previous month is deliberate because recent AGMARKNET
records can be corrected or completed after the initial publication.

StorageEngine performs canonical upserts, so rerunning this command is
idempotent.
"""

from __future__ import annotations

import argparse
import logging
from datetime import date, datetime
from pathlib import Path
from typing import Optional, Sequence, Tuple
from zoneinfo import ZoneInfo

from .agmarknet_incremental import update_month
from .agmarknet_catalog import AgmarknetCatalog
from .agmarknet_scope import PUNE_PIMPRI_ONION, AgmarknetScope
from .refresh_config import (
    DEFAULT_REFRESH_CONFIG_PATH,
    RefreshTarget,
    load_refresh_targets,
)
from .config import Config, default_config
from .storage import StorageEngine

logger = logging.getLogger(__name__)


def _month_years_back(
    year: int,
    month: int,
    months_back: int,
) -> Tuple[int, int]:
    """Return year/month shifted backwards by ``months_back``."""
    total = year * 12 + (month - 1)
    total -= months_back

    return (
        total // 12,
        total % 12 + 1,
    )


def months_to_refresh(
    today: date,
    months_back: int = 1,
) -> Sequence[Tuple[int, int]]:
    """Return current month plus ``months_back`` previous months."""
    result = []

    for offset in range(months_back, -1, -1):
        result.append(
            _month_years_back(
                today.year,
                today.month,
                offset,
            )
        )

    return result


KOLKATA_TZ = ZoneInfo("Asia/Kolkata")


def _today_ist() -> date:
    """Return today's date in the India timezone, independent of host TZ."""
    return datetime.now(KOLKATA_TZ).date()


def _scope_report(scope: AgmarknetScope) -> dict:
    return {
        "commodity": scope.commodity,
        "state": scope.state,
        "district": scope.district,
        "market": scope.market,
        "commodity_id": scope.commodity_id,
        "state_id": scope.state_id,
        "district_id": scope.district_id,
        "market_id": scope.market_id,
    }


def _run_scope_update(
    scope: AgmarknetScope,
    config: Optional[Config] = None,
    months_back: int = 1,
    force_month: Optional[Tuple[int, int]] = None,
    today: Optional[date] = None,
) -> dict:
    """Refresh recent months for one resolved AGMARKNET scope."""
    if months_back < 0:
        raise ValueError("months_back must be >= 0")

    cfg = config or default_config
    storage = StorageEngine(cfg)

    if force_month is not None:
        months = [force_month]
    else:
        months = months_to_refresh(
            today or _today_ist(),
            months_back=months_back,
        )

    results = []
    errors = []

    for year, month in months:
        logger.info(
            "Refreshing AGMARKNET-direct %04d-%02d for %s | %s",
            year,
            month,
            scope.commodity,
            scope.market,
        )

        try:
            result = update_month(
                year,
                month,
                scope=scope,
                storage=storage,
                export_parquet=True,
            )
        except Exception as exc:
            message = str(exc)
            logger.exception(
                "Refresh failed for %04d-%02d: %s | %s",
                year,
                month,
                scope.commodity,
                scope.market,
            )
            errors.append(
                {
                    "year": year,
                    "month": month,
                    "error": message,
                }
            )
            continue

        results.append(
            {
                key: value
                for key, value in result.items()
                if key != "daily"
            }
        )

    status = "SUCCESS" if not errors else "PARTIAL"

    return {
        "source": "Agmarknet-direct",
        "scope": _scope_report(scope),
        "months": [
            {"year": year, "month": month}
            for year, month in months
        ],
        "results": results,
        "errors": errors,
        "status": status,
        "n_saved_total": sum(
            int(result.get("n_saved", 0))
            for result in results
        ),
        "n_new_total": sum(
            int(result.get("n_new", 0))
            for result in results
        ),
    }


def run_update(
    scope: AgmarknetScope = PUNE_PIMPRI_ONION,
    config: Optional[Config] = None,
    months_back: int = 1,
    force_month: Optional[Tuple[int, int]] = None,
) -> dict:
    """Refresh recent AGMARKNET-direct months for one scope."""
    return _run_scope_update(
        scope=scope,
        config=config,
        months_back=months_back,
        force_month=force_month,
    )


def run_updates(
    scopes: Sequence[AgmarknetScope],
    config: Optional[Config] = None,
    months_back: int = 1,
    force_month: Optional[Tuple[int, int]] = None,
) -> dict:
    """Refresh all supplied scopes, continuing when one scope/month fails."""
    if not scopes:
        raise ValueError("At least one AGMARKNET scope is required.")

    series_results = []

    for scope in scopes:
        try:
            report = _run_scope_update(
                scope=scope,
                config=config,
                months_back=months_back,
                force_month=force_month,
            )
        except Exception as exc:
            logger.exception(
                "Unexpected refresh failure for %s | %s",
                scope.commodity,
                scope.market,
            )
            report = {
                "source": "Agmarknet-direct",
                "scope": _scope_report(scope),
                "months": [],
                "results": [],
                "errors": [
                    {"error": str(exc)}
                ],
                "status": "ERROR",
                "n_saved_total": 0,
            }

        series_results.append(report)

    failed = sum(
        report["status"] != "SUCCESS"
        for report in series_results
    )

    return {
        "source": "Agmarknet-direct",
        "series": series_results,
        "n_series": len(series_results),
        "n_succeeded": len(series_results) - failed,
        "n_failed": failed,
        "status": "SUCCESS" if failed == 0 else "PARTIAL",
        "n_saved_total": sum(
            int(report.get("n_saved_total", 0))
            for report in series_results
        ),
        "n_new_total": sum(
            int(report.get("n_new_total", 0))
            for report in series_results
        ),
    }


def resolve_refresh_targets(
    catalog: AgmarknetCatalog,
    targets: Sequence[RefreshTarget],
) -> tuple[list[AgmarknetScope], list[dict]]:
    """Resolve configured human-readable series through the AGMARKNET catalog."""
    scopes: list[AgmarknetScope] = []
    errors: list[dict] = []

    for target in targets:
        try:
            scope = catalog.resolve_scope(
                target.commodity,
                target.state,
                target.district,
                target.market,
            )
            scopes.append(scope)
        except ValueError as exc:
            logger.error(
                "Could not resolve refresh target %r: %s",
                target.name,
                exc,
            )
            errors.append(
                {
                    "target": target.as_dict(),
                    "error": str(exc),
                }
            )

    return scopes, errors


def _parse_force_month(value: str) -> Tuple[int, int]:
    """Parse YYYY-MM."""
    try:
        year_str, month_str = value.split("-", 1)
        year = int(year_str)
        month = int(month_str)
    except (ValueError, AttributeError):
        raise argparse.ArgumentTypeError(
            "force month must use YYYY-MM"
        )

    if not (1 <= month <= 12):
        raise argparse.ArgumentTypeError(
            "force month must use a month from 01 to 12"
        )

    return year, month

def _precompute_forecast_scope(
    scope: AgmarknetScope,
    config: Optional[Config] = None,
) -> dict:
    """Prepare adaptive price/arrival selections for one scope."""
    from forecasting.precompute import (
        DEFAULT_PRECOMPUTE_HORIZONS,
        precompute_series,
    )

    cfg = config or default_config

    return precompute_series(
        commodity=scope.commodity,
        state=scope.state,
        district=scope.district,
        market=scope.market,
        db_path=str(cfg.DUCKDB_PATH),
        horizons=DEFAULT_PRECOMPUTE_HORIZONS,
    )

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Refresh recent AGMARKNET-direct data for one series "
            "or all configured refresh targets."
        )
    )

    parser.add_argument(
        "--all",
        action="store_true",
        dest="refresh_all",
        help="Refresh all enabled series in refresh_targets.json.",
    )

    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_REFRESH_CONFIG_PATH,
        help=(
            "JSON refresh-target configuration used with --all. "
            f"Default: {DEFAULT_REFRESH_CONFIG_PATH}."
        ),
    )

    parser.add_argument(
        "--commodity",
        default=PUNE_PIMPRI_ONION.commodity,
    )

    parser.add_argument(
        "--state",
        default=PUNE_PIMPRI_ONION.state,
    )

    parser.add_argument(
        "--district",
        default=PUNE_PIMPRI_ONION.district,
    )

    parser.add_argument(
        "--market",
        default=PUNE_PIMPRI_ONION.market,
    )

    parser.add_argument(
        "--months-back",
        type=int,
        default=1,
        help=(
            "Refresh this many previous months in addition to the "
            "current month. Default: 1."
        ),
    )

    parser.add_argument(
        "--precompute-forecasts",
        action="store_true",
        help=(
            "After data refresh, prepare adaptive price and arrival "
            "selections for daily horizons 1..7 so the HTTP/UI request "
            "does not perform walk-forward model selection."
        ),
    )

    parser.add_argument(
        "--force-month",
        type=_parse_force_month,
        default=None,
        metavar="YYYY-MM",
        help="Refresh only the specified month.",
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.INFO,
        format="%(levelname)s %(message)s",
    )

    try:
        catalog = AgmarknetCatalog()

        if args.refresh_all:
            targets = load_refresh_targets(args.config)
            scopes, resolution_errors = resolve_refresh_targets(
                catalog,
                targets,
            )

            if not scopes and resolution_errors:
                print("No configured refresh targets could be resolved.")
                return 1

            report = run_updates(
                scopes=scopes,
                months_back=args.months_back,
                force_month=args.force_month,
            )

            if resolution_errors:
                report["resolution_errors"] = resolution_errors
                report["n_failed"] += len(resolution_errors)
                report["status"] = "PARTIAL"
            precompute_reports = []

            if args.precompute_forecasts:
                # run_updates() preserves scope order, so these correspond directly.
                for scope, series_report in zip(
                    scopes,
                    report["series"],
                ):
                    if series_report["status"] == "ERROR":
                        continue

                    try:
                        prep = _precompute_forecast_scope(
                            scope
                        )
                    except Exception as exc:  # noqa: BLE001
                        logger.exception(
                            "Forecast precompute failed for %s | %s",
                            scope.commodity,
                            scope.market,
                        )

                        prep = {
                            "series_label": (
                                f"{scope.commodity} | "
                                f"{scope.state} | "
                                f"{scope.district} | "
                                f"{scope.market}"
                            ),
                            "status": "ERROR",
                            "targets": {},
                            "errors": [
                                {"error": str(exc)}
                            ],
                        }

                    precompute_reports.append(
                        prep
                    )

                report["precompute"] = (
                    precompute_reports
                )

                if any(
                    item.get("status") != "SUCCESS"
                    for item in precompute_reports
                ):
                    report["status"] = "PARTIAL"
            print()
            print("=" * 72)
            print("AGMARKNET-DIRECT MULTI-SERIES INCREMENTAL UPDATE")
            print("=" * 72)
            print(f"Configured targets: {len(targets)}")
            print(f"Resolved targets:   {len(scopes)}")
            print(f"Successful:         {report['n_succeeded']}")
            print(f"Failed/partial:     {report['n_failed']}")
            print()

            for series in report["series"]:
                scope = series["scope"]
                print(
                    f"{series['status']:<7} "
                    f"{scope['commodity']} | {scope['state']} | "
                    f"{scope['district']} | {scope['market']} | "
                    f"saved={series['n_saved_total']}"
                    f"new={series.get('n_new_total', 0)}"
                )

            if resolution_errors:
                print()
                print("Unresolved configured targets:")
                for item in resolution_errors:
                    print(
                        f"- {item['target']['name']}: "
                        f"{item['error']}"
                    )

            print()
            print(
                f"Total saved/upserted: "
                f"{report['n_saved_total']} | "
                f"New records added: "
                f"{report.get('n_new_total', 0)}"
            )
            if args.precompute_forecasts:
                print()
                print("FORECAST PRECOMPUTE")

                for item in precompute_reports:
                    print(
                        f"{item.get('status', 'ERROR'):<7} "
                        f"{item.get('series_label', 'unknown')}"
                    )

                    for (
                        target_name,
                        target_report,
                    ) in item.get("targets", {}).items():

                        models = ", ".join(
                            f"h{h}={model}"
                            for h, model in target_report.get(
                                "models",
                                {}
                            ).items()
                        )

                        print(
                            f"  {target_name}: "
                            f"{models}"
                        )

                    for error in item.get(
                        "errors",
                        [],
                    ):
                        print(
                            f"  ERROR "
                            f"{error.get('target', '')}: "
                            f"{error.get('error', '')}"
                        )
            print("=" * 72)
            print()
            return 0 if report["status"] == "SUCCESS" else 1

        scope = catalog.resolve_scope(
            args.commodity,
            args.state,
            args.district,
            args.market,
        )

        report = run_update(
            scope=scope,
            months_back=args.months_back,
            force_month=args.force_month,
        )

        precompute_reports = []

        if (
            args.precompute_forecasts
            and report["status"] != "ERROR"
        ):
            try:
                prep = _precompute_forecast_scope(
                    scope
                )
            except Exception as exc:  # noqa: BLE001
                logger.exception(
                    "Forecast precompute failed for %s | %s",
                    scope.commodity,
                    scope.market,
                )

                prep = {
                    "series_label": (
                        f"{scope.commodity} | "
                        f"{scope.state} | "
                        f"{scope.district} | "
                        f"{scope.market}"
                    ),
                    "status": "ERROR",
                    "targets": {},
                    "errors": [
                        {"error": str(exc)}
                    ],
                }

            precompute_reports.append(
                prep
            )

            report["precompute"] = (
                precompute_reports
            )

            if prep.get("status") != "SUCCESS":
                report["status"] = "PARTIAL"

    except ValueError as exc:
        parser.error(str(exc))
        return 2

    print()
    print("=" * 72)
    print("AGMARKNET-DIRECT INCREMENTAL UPDATE")
    print("=" * 72)
    print(
        f"Scope: {scope.commodity} | "
        f"{scope.state} | "
        f"{scope.district} | "
        f"{scope.market}"
    )
    print("Source: Agmarknet-direct")
    print()

    for result in report["results"]:
        print(
            f"{result['year']}-{result['month']:02d}: "
            f"raw={result['n_raw_fetched']} "
            f"market={result['n_market']} "
            f"canonical={result['n_canonical']} "
            f"saved={result['n_saved']}"
            f"new={result.get('n_new', 0)}"
        )

    if report.get("errors"):
        print()
        print("Errors:")
        for error in report["errors"]:
            print(
                f"- {error.get('year', '?')}-"
                f"{error.get('month', '?')}: "
                f"{error['error']}"
            )

    print()

    if args.precompute_forecasts:
        print()
        print("FORECAST PRECOMPUTE")

        for item in precompute_reports:
            print(
                f"{item.get('status', 'ERROR'):<7} "
                f"{item.get('series_label', 'unknown')}"
            )

            for (
                target_name,
                target_report,
            ) in item.get("targets", {}).items():

                models = ", ".join(
                    f"h{h}={model}"
                    for h, model in target_report.get(
                        "models",
                        {}
                    ).items()
                )

                print(
                    f"  {target_name}: "
                    f"{models}"
                )

            for error in item.get(
                "errors",
                [],
            ):
                print(
                    f"  ERROR "
                    f"{error.get('target', '')}: "
                    f"{error.get('error', '')}"
                )

    print(
        f"Total saved/upserted: "
        f"{report['n_saved_total']} | "
        f"New records added: "
        f"{report.get('n_new_total', 0)}"
    )
    print("=" * 72)
    print()

    return 0 if report["status"] == "SUCCESS" else 1


if __name__ == "__main__":
    raise SystemExit(main())