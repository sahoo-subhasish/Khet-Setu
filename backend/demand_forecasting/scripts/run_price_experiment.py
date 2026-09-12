"""Run the recent-window AGMARKNET-direct price forecasting experiment."""

from __future__ import annotations

import logging
import os
import sys

# Make repository imports work when called from the repo root or this folder.
THIS_DIR = os.path.dirname(os.path.abspath(__file__))
FORECAST_DIR = os.path.dirname(THIS_DIR)
REPO_ROOT = os.path.dirname(os.path.dirname(FORECAST_DIR))

for path in (REPO_ROOT, FORECAST_DIR):
    if path not in sys.path:
        sys.path.insert(0, path)

from backend.demand_forecasting.forecasting.price_experiment import (  # noqa: E402
    build_experiment,
    save_report,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s %(message)s",
)

DB_PATH = os.path.join(
    FORECAST_DIR,
    "data",
    "mandi_data.duckdb",
)

OUTPUT_PATH = os.path.join(
    FORECAST_DIR,
    "data",
    "price",
    "punepimpri",
    "price_window_experiment.json",
)


def main() -> int:
    logging.info("DB: %s", DB_PATH)
    logging.info("Output: %s", OUTPUT_PATH)

    report = build_experiment(DB_PATH)
    save_report(report, OUTPUT_PATH)

    print("\n=== PRICE WINDOW EXPERIMENT ===")
    print("Series:", report["series"]["commodity"],
          "|", report["series"]["market"])
    print("Source:", report["source"])
    print("Dataset:",
          report["dataset"]["first_date"],
          "→",
          report["dataset"]["last_date"])

    print("\nSelected windows:")
    for horizon, selection in report["selection_results"].items():
        print(
            f"  {horizon}d -> {selection['winner']}"
        )

    print("\nUntouched 2026:")
    for horizon, result in report["untouched_2026"].items():
        print(
            f"  {horizon}d "
            f"window={result['window']} "
            f"n={result['test_observed_targets']} "
            f"MAE={result['models']['gbt_ml']['mae']:.2f} "
            f"MA7={result['models']['moving_average']['mae']:.2f} "
            f"Last={result['models']['last_value']['mae']:.2f}"
        )

    print("\nSaved:", OUTPUT_PATH)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())