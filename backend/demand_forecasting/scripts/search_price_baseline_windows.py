from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import numpy as np
import pandas as pd

from forecasting.baselines import baseline_moving_average
from forecasting.dataset import GapConfig, build_dataset
from forecasting.evaluation import mae
from forecasting.series import SeriesConfig, SeriesKey


DB_PATH = "data/mandi_data.duckdb"

HORIZONS = (1, 3, 7)

YEARS = (2023, 2024, 2025, 2026)

# Search several causal trailing windows.
WINDOWS = (3, 5, 7, 10, 14, 21, 30)

SERIES = SeriesKey(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
    variety="All",
    grade="All",
)


def main():

    print()
    print("=" * 72)
    print("PRICE BASELINE WINDOW SEARCH")
    print("=" * 72)

    print(
        f"Series: {SERIES.label()}"
    )

    print(
        f"Windows tested: {WINDOWS}"
    )

    print(
        f"Years: {YEARS}"
    )

    print()

    config = SeriesConfig(
        key=SERIES,
        target="modal_price",
        horizons=list(HORIZONS),
        source="agmarknet-direct",
    )

    print(
        "Loading AGMARKNET dataset...",
        flush=True,
    )

    base = build_dataset(
        config,
        db_path=DB_PATH,
        gap_cfg=GapConfig(
            short_gap_max=7,
            method="ffill",
        ),
    )

    print(
        f"Dataset loaded: {len(base)} rows",
        flush=True,
    )

    from forecasting.features import add_features

    features = add_features(
        base,
        horizons=list(HORIZONS),
        include_arrivals=False,
    )

    features = (
        features
        .sort_values("date")
        .reset_index(drop=True)
    )

    dates = pd.to_datetime(features["date"])

    history = features["target"]

    all_results = []

    for horizon in HORIZONS:

        print()
        print(
            f"--- H{horizon} ---"
        )

        for window in WINDOWS:

            yearly_mae = []

            print(
                f"  Testing window={window}..."
            )

            for year in YEARS:

                test_mask = (
                    (dates >= pd.Timestamp(
                        f"{year}-01-01"
                    ))
                    & (
                        dates <= pd.Timestamp(
                            f"{year}-12-31"
                        )
                    )
                )

                # Strictly observed t+h target.
                future_status = (
                    features["value_status"]
                    .shift(-horizon)
                )

                strict_mask = (
                    features[f"target_{horizon}d"].notna()
                    & future_status.eq("observed")
                )

                eval_mask = (
                    test_mask
                    & strict_mask
                )
                indices = np.flatnonzero(
                    eval_mask.to_numpy()
                )

                if len(indices) == 0:
                    continue

                actual = (
                    features
                    .iloc[indices][
                        f"target_{horizon}d"
                    ]
                    .to_numpy(dtype=float)
                )

                predictions = np.asarray(
                    [
                        baseline_moving_average(
                            history.iloc[:i + 1],
                            window,
                            horizon,
                        )
                        for i in indices
                    ],
                    dtype=float,
                )

                valid = (
                    np.isfinite(actual)
                    & np.isfinite(predictions)
                )

                if not valid.any():
                    continue

                score = float(
                    mae(
                        actual[valid],
                        predictions[valid],
                    )
                )

                yearly_mae.append(score)

                all_results.append({
                    "horizon": horizon,
                    "window": window,
                    "year": year,
                    "n": int(valid.sum()),
                    "mae": score,
                })

                print(
                    f"    {year}: "
                    f"MAE={score:.2f} "
                    f"(n={int(valid.sum())})"
                )

            if yearly_mae:

                print(
                    f"    MEAN: "
                    f"{np.mean(yearly_mae):.2f}"
                )

    # -----------------------------------------------------------------
    # Summary
    # -----------------------------------------------------------------

    result_df = pd.DataFrame(all_results)

    print()
    print("=" * 72)
    print("BASELINE WINDOW SUMMARY")
    print("=" * 72)

    winners = {}

    for horizon in HORIZONS:

        subset = result_df[
            result_df["horizon"] == horizon
        ]

        summary = (
            subset
            .groupby("window")
            .agg(
                mean_mae=("mae", "mean"),
                median_mae=("mae", "median"),
                n_years=("year", "nunique"),
            )
            .reset_index()
            .sort_values(
                ["mean_mae", "median_mae"]
            )
        )

        winner = summary.iloc[0]

        winners[horizon] = int(
            winner["window"]
        )

        print()
        print(f"H{horizon}:")

        print(
            summary.to_string(
                index=False,
                formatters={
                    "mean_mae": "{:.2f}".format,
                    "median_mae": "{:.2f}".format,
                },
            )
        )

        print(
            f"\n  BEST WINDOW: "
            f"{int(winner['window'])} days"
        )

        print(
            f"  BEST MEAN MAE: "
            f"{winner['mean_mae']:.2f}"
        )

    # -----------------------------------------------------------------
    # 2026 specifically
    # -----------------------------------------------------------------

    print()
    print("=" * 72)
    print("2026 HOLDOUT")
    print("=" * 72)

    for horizon in HORIZONS:

        subset = result_df[
            (result_df["horizon"] == horizon)
            & (result_df["year"] == 2026)
        ]

        subset = subset.sort_values("mae")

        print()
        print(f"H{horizon}:")

        for _, row in subset.iterrows():

            print(
                f"  MA{int(row['window']):<2}: "
                f"{row['mae']:.2f}"
            )

        best = subset.iloc[0]

        print(
            f"  -> Best 2026 window: "
            f"{int(best['window'])} days "
            f"({best['mae']:.2f} MAE)"
        )

    print()
    print("=" * 72)
    print("RECOMMENDED BASELINE WINDOWS")
    print("=" * 72)

    for horizon in HORIZONS:
        print(
            f"H{horizon}: "
            f"MA{winners[horizon]}"
        )

    print()
    print("No production artifacts were modified.")
    print()


if __name__ == "__main__":
    main()