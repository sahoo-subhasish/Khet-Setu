"""Production incremental updater for verified AGMARKNET-direct data.

This command intentionally operates on verified scopes only.

For now the repository contains one verified scope:

    Onion / Maharashtra / Pune / Pune(Pimpri)

The updater refreshes:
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
from calendar import monthrange
from datetime import date
from pathlib import Path
from typing import Optional, Sequence, Tuple

from .agmarknet_incremental import update_month
from .agmarknet_catalog import AgmarknetCatalog
from .agmarknet_scope import PUNE_PIMPRI_ONION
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


def run_update(
    scope = PUNE_PIMPRI_ONION,
    config: Optional[Config] = None,
    months_back: int = 1,
    force_month: Optional[Tuple[int, int]] = None,
) -> dict:
    """Refresh recent AGMARKNET-direct months for one verified scope."""
    if months_back < 0:
        raise ValueError(
            "months_back must be >= 0"
        )

    cfg = config or default_config

    storage = StorageEngine(cfg)

    if force_month is not None:
        months = [force_month]
    else:
        months = months_to_refresh(
            date.today(),
            months_back=months_back,
        )

    results = []

    for year, month in months:
        logger.info(
            "Refreshing AGMARKNET-direct %04d-%02d for %s",
            year,
            month,
            scope.market,
        )

        result = update_month(
            year,
            month,
            scope=scope,
            storage=storage,
            export_parquet=True,
        )

        results.append(result)

    return {
        "source": "Agmarknet-direct",
        "scope": {
            "commodity": scope.commodity,
            "state": scope.state,
            "district": scope.district,
            "market": scope.market,
            "commodity_id": scope.commodity_id,
            "state_id": scope.state_id,
            "district_id": scope.district_id,
        },
        "months": [
            {
                "year": year,
                "month": month,
            }
            for year, month in months
        ],
        "results": [
            {
                key: value
                for key, value in result.items()
                if key != "daily"
            }
            for result in results
        ],
        "n_saved_total": sum(
            int(result.get("n_saved", 0))
            for result in results
        ),
    }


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


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Refresh recent AGMARKNET-direct data for a verified scope."
        )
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
    print(
        "Source: Agmarknet-direct"
    )
    print()

    for result in report["results"]:
        print(
            f"{result['year']}-{result['month']:02d}: "
            f"raw={result['n_raw_fetched']} "
            f"market={result['n_market']} "
            f"canonical={result['n_canonical']} "
            f"saved={result['n_saved']}"
        )

    print()
    print(
        f"Total saved/upserted: "
        f"{report['n_saved_total']}"
    )
    print("=" * 72)
    print()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())