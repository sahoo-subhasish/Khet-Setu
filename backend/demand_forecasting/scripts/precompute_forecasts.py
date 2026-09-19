"""Prepare adaptive forecasting selections before the UI serves forecasts.

Run from:
    backend/demand_forecasting

This prepares both modal-price and arrival-quantity adaptive selections
for horizons 1..7 for every enabled production refresh target.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
DEMAND_FORECASTING_DIR = SCRIPT_DIR.parent

if str(DEMAND_FORECASTING_DIR) not in sys.path:
    sys.path.insert(
        0,
        str(DEMAND_FORECASTING_DIR),
    )


from data_collector.config import default_config  # noqa: E402
from data_collector.refresh_config import (  # noqa: E402
    DEFAULT_REFRESH_CONFIG_PATH,
    load_refresh_targets,
)
from forecasting.precompute import (  # noqa: E402
    DEFAULT_PRECOMPUTE_HORIZONS,
    precompute_series,
)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Precompute adaptive price and arrival selections "
            "for all enabled AGMARKNET refresh targets."
        )
    )

    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_REFRESH_CONFIG_PATH,
        help=(
            "JSON refresh-target configuration. "
            f"Default: {DEFAULT_REFRESH_CONFIG_PATH}."
        ),
    )

    return parser


def main(
    argv: list[str] | None = None,
) -> int:
    args = build_parser().parse_args(argv)

    targets = load_refresh_targets(
        args.config
    )

    db_path = str(
        default_config.DUCKDB_PATH
    )

    successes = 0

    print("=" * 72)
    print("ADAPTIVE FORECAST PRECOMPUTE")
    print("=" * 72)
    print(
        f"Configured targets: {len(targets)}"
    )
    print(
        "Prepared horizons:  "
        f"{DEFAULT_PRECOMPUTE_HORIZONS[0]}"
        ".."
        f"{DEFAULT_PRECOMPUTE_HORIZONS[-1]}"
    )
    print()

    for target in targets:
        result = precompute_series(
            commodity=target.commodity,
            state=target.state,
            district=target.district,
            market=target.market,
            db_path=db_path,
            horizons=DEFAULT_PRECOMPUTE_HORIZONS,
        )

        status = result["status"]

        if status == "SUCCESS":
            successes += 1

        print(
            f"{status:<7} "
            f"{result['series_label']}"
        )

        for (
            target_name,
            target_report,
        ) in result["targets"].items():

            print(
                f"  {target_name}"
            )

            models = target_report["models"]
            maes = target_report["mae"]
            evaluated = target_report[
                "evaluated_models"
            ]
            n_eval = target_report[
                "n_eval"
            ]

            for horizon in DEFAULT_PRECOMPUTE_HORIZONS:
                h = str(horizon)

                candidate_text = ", ".join(
                    f"{name}={value}"
                    for name, value in (
                        evaluated.get(h, {})
                    ).items()
                )

                print(
                    f"    h{horizon}: "
                    f"selected={models.get(h)} "
                    f"MAE={maes.get(h)} "
                    f"n_eval={n_eval.get(h)}"
                )

                print(
                    f"      candidates: "
                    f"{candidate_text}"
                )

        for error in result["errors"]:
            print(
                f"  ERROR "
                f"{error.get('target', '')}: "
                f"{error.get('error', '')}"
            )

        print()

    print("=" * 72)
    print(
        f"Successful: "
        f"{successes}/{len(targets)}"
    )
    print("=" * 72)

    return (
        0
        if successes == len(targets)
        else 1
    )


if __name__ == "__main__":
    raise SystemExit(
        main()
    )