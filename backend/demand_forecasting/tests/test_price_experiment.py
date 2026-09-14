"""Unit tests for the recent-window price experiment."""

import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(
    0,
    os.path.join(
        os.path.dirname(__file__),
        "..",
    ),
)

from forecasting.price_experiment import (  # noqa: E402
    _future_observed_mask,
    _split_train_validation,
    select_window,
)


class TestFutureObservedMask(unittest.TestCase):

    def test_only_genuine_future_observations_are_selected(self):
        dates = pd.date_range("2025-01-01", periods=5, freq="D")

        df = pd.DataFrame({
            "date": dates,
            "target": [100, 101, 102, 103, 104],
            "value_status": [
                "observed",
                "observed",
                "imputed",
                "observed",
                "observed",
            ],
        })

        df["target_1d"] = df["target"].shift(-1)

        mask = _future_observed_mask(df, 1)

        # t=0 -> future t+1 observed
        self.assertTrue(bool(mask.iloc[0]))

        # t=1 -> future t+1 is imputed, so reject
        self.assertFalse(bool(mask.iloc[1]))

        # t=3 -> future t+1 observed
        self.assertTrue(bool(mask.iloc[3]))

        # Last row has no future target
        self.assertFalse(bool(mask.iloc[4]))


class TestChronologicalSplit(unittest.TestCase):

    def test_train_before_validation(self):
        df = pd.DataFrame({
            "date": pd.date_range(
                "2025-01-01",
                periods=20,
                freq="D",
            ),
            "target": np.arange(20, dtype=float),
        })

        train, validation = _split_train_validation(df, val_frac=0.20)

        self.assertLess(
            pd.to_datetime(train["date"]).max(),
            pd.to_datetime(validation["date"]).min(),
        )

        self.assertEqual(
            len(train) + len(validation),
            len(df),
        )


class TestWindowSelection(unittest.TestCase):

    def test_selects_lowest_mean_mae(self):
        rows = []

        for year, values in {
            2023: {"3yr": 200, "5yr": 180, "7yr": 190},
            2024: {"3yr": 210, "5yr": 170, "7yr": 200},
            2025: {"3yr": 190, "5yr": 175, "7yr": 205},
        }.items():
            for window, mae_value in values.items():
                rows.append({
                    "horizon": 1,
                    "evaluation_year": year,
                    "window": window,
                    "models": {
                        "gbt_ml": {
                            "mae": mae_value,
                        }
                    },
                })

        result = select_window(rows, horizon=1)

        self.assertEqual(
            result["winner"],
            "5yr",
        )


if __name__ == "__main__":
    unittest.main()