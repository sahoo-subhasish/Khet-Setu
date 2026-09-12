"""
Analyze GBT price forecasting performance against simple baselines.

This is an analysis-only step:
- reads the existing price_window_experiment.json
- does not retrain models
- does not modify production .joblib artifacts
- does not alter the untouched 2026 holdout

Run from:
    backend/demand_forecasting

Command:
    python scripts/analyze_price_baselines.py
"""

from __future__ import annotations

import json
from pathlib import Path
from statistics import mean


ROOT = Path(__file__).resolve().parents[1]

REPORT_PATH = (
    ROOT
    / "data"
    / "price"
    / "punepimpri"
    / "price_window_experiment.json"
)

OUTPUT_PATH = (
    ROOT
    / "data"
    / "price"
    / "punepimpri"
    / "price_baseline_comparison.json"
)


BASELINES = {
    "last_value": "last_value",
    "moving_average": "moving_average",
    "seasonal_naive": "seasonal_naive",
}


def pct_improvement(baseline_mae: float, gbt_mae: float) -> float:
    """
    Positive = GBT is better than baseline.
    Negative = GBT is worse than baseline.
    """
    if baseline_mae == 0:
        return 0.0
    return ((baseline_mae - gbt_mae) / baseline_mae) * 100.0


def pooled_mae(rows: list[dict], model_key: str) -> float:
    """
    Compute pooled MAE across years using each year's observed test count.

    Since raw_results stores each year's MAE rather than individual errors,
    this is reconstructed as:
        sum(year_mae * year_n) / sum(year_n)
    """
    total_n = 0
    total_error = 0.0

    for row in rows:
        n = int(row["test_observed_targets"])
        mae = float(row["models"][model_key]["mae"])

        total_n += n
        total_error += mae * n

    if total_n == 0:
        raise ValueError("Cannot compute pooled MAE with zero test observations.")

    return total_error / total_n


def validate_report(report: dict) -> None:
    required = {
        "selection_results",
        "raw_results",
        "untouched_2026",
        "selection_years",
    }

    missing = required - report.keys()
    if missing:
        raise ValueError(
            f"Experiment report is missing required fields: {sorted(missing)}"
        )


def main() -> None:
    if not REPORT_PATH.exists():
        raise FileNotFoundError(
            f"Experiment report not found:\n{REPORT_PATH}\n\n"
            "Run scripts/run_price_experiment.py first."
        )

    with REPORT_PATH.open("r", encoding="utf-8") as f:
        report = json.load(f)

    validate_report(report)

    selection_years = [int(y) for y in report["selection_years"]]
    raw_results = report["raw_results"]
    selection_results = report["selection_results"]

    horizons = sorted(int(h) for h in selection_results.keys())

    output = {
        "series": report["series"],
        "source": report["source"],
        "target": report["target"],
        "selection_years": selection_years,
        "untouched_test_year": report.get("untouched_test_year"),
        "analysis_method": {
            "selection_rule": (
                "Use the already-selected window for each horizon from "
                "selection_results."
            ),
            "historical_metric": (
                "Macro mean of yearly MAE across selection years, matching "
                "the existing window-selection methodology."
            ),
            "pooled_metric": (
                "Observation-weighted pooled MAE reconstructed from yearly "
                "MAE and test_observed_targets."
            ),
            "gbt_vs_baseline_percent": (
                "(baseline_MAE - GBT_MAE) / baseline_MAE * 100"
            ),
            "positive_percent_means": "GBT is better",
            "negative_percent_means": "GBT is worse",
            "production_artifacts_modified": False,
            "2026_holdout_modified": False,
        },
        "horizons": {},
    }

    print("=== PRICE BASELINE COMPARISON ===")
    print(
        f"Series: {report['series']['commodity']} | "
        f"{report['series']['market']}"
    )
    print(f"Source: {report['source']}")
    print(f"Historical years: {selection_years}")
    print()

    for horizon in horizons:
        selection = selection_results[str(horizon)]
        selected_window = selection["winner"]

        rows = [
            row
            for row in raw_results
            if int(row["horizon"]) == horizon
            and row["window"] == selected_window
            and int(row["evaluation_year"]) in selection_years
        ]

        rows.sort(key=lambda r: int(r["evaluation_year"]))

        if len(rows) != len(selection_years):
            raise ValueError(
                f"H{horizon}: expected one selected-window row for each "
                f"selection year, found {len(rows)}."
            )

        model_keys = ["gbt_ml", *BASELINES.keys()]

        macro_mean_mae = {
            key: mean(
                float(row["models"][key]["mae"])
                for row in rows
            )
            for key in model_keys
        }

        pooled = {
            key: pooled_mae(rows, key)
            for key in model_keys
        }

        baseline_macro = {
            display: macro_mean_mae[key]
            for display, key in BASELINES.items()
        }

        best_baseline_key = min(
            BASELINES.keys(),
            key=lambda key: macro_mean_mae[key],
        )

        best_baseline_name = {
            "last_value": "last_value",
            "moving_average": "moving_average",
            "seasonal_naive": "seasonal_naive",
        }[best_baseline_key]

        gbt_macro = macro_mean_mae["gbt_ml"]
        gbt_pooled = pooled["gbt_ml"]

        result = {
            "horizon": horizon,
            "selected_window": selected_window,
            "years_evaluated": [
                int(row["evaluation_year"]) for row in rows
            ],
            "test_observations": {
                str(int(row["evaluation_year"])): int(
                    row["test_observed_targets"]
                )
                for row in rows
            },
            "yearly_mae": {
                str(int(row["evaluation_year"])): {
                    "gbt_ml": float(row["models"]["gbt_ml"]["mae"]),
                    "last_value": float(
                        row["models"]["last_value"]["mae"]
                    ),
                    "moving_average": float(
                        row["models"]["moving_average"]["mae"]
                    ),
                    "seasonal_naive": float(
                        row["models"]["seasonal_naive"]["mae"]
                    ),
                }
                for row in rows
            },
            "macro_mean_mae": macro_mean_mae,
            "pooled_mae": pooled,
            "gbt_improvement_percent_vs_baseline": {
                key: pct_improvement(
                    macro_mean_mae[key],
                    gbt_macro,
                )
                for key in BASELINES
            },
            "gbt_improvement_percent_vs_best_baseline": pct_improvement(
                macro_mean_mae[best_baseline_key],
                gbt_macro,
            ),
            "best_historical_baseline": best_baseline_name,
            "gbt_yearly_wins": sum(
                float(row["models"]["gbt_ml"]["mae"])
                < min(
                    float(row["models"][key]["mae"])
                    for key in BASELINES
                )
                for row in rows
            ),
            "year_count": len(rows),
        }

        output["horizons"][str(horizon)] = result

        print(f"H{horizon}  selected window = {selected_window}")
        print(
            f"  GBT             mean MAE: {gbt_macro:.2f} | "
            f"pooled MAE: {gbt_pooled:.2f}"
        )
        print(
            f"  Last Value      mean MAE: "
            f"{macro_mean_mae['last_value']:.2f} | "
            f"pooled MAE: {pooled['last_value']:.2f}"
        )
        print(
            f"  Moving Average  mean MAE: "
            f"{macro_mean_mae['moving_average']:.2f} | "
            f"pooled MAE: {pooled['moving_average']:.2f}"
        )
        print(
            f"  Seasonal Naive   mean MAE: "
            f"{macro_mean_mae['seasonal_naive']:.2f} | "
            f"pooled MAE: {pooled['seasonal_naive']:.2f}"
        )
        print(
            f"  Best baseline: {best_baseline_name}"
        )
        print(
            f"  GBT vs best baseline: "
            f"{result['gbt_improvement_percent_vs_best_baseline']:+.2f}%"
        )
        print(
            f"  GBT yearly wins: "
            f"{result['gbt_yearly_wins']}/{result['year_count']}"
        )
        print()

    with OUTPUT_PATH.open("w", encoding="utf-8") as f:
        json.dump(output, f, indent=2)

    print(f"Saved: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()