"""Deterministic unit tests for the forecasting sub-package.

All tests use synthetic data -- no live API calls and no production DB.
The forecasting layer is AGMARKNET-direct only.
"""

from __future__ import annotations

import sys
import unittest
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from forecasting.dataset import (  # noqa: E402
    GAP_FILLED,
    GAP_MISSING,
    GAP_OBSERVED,
    GapConfig,
    _missing_run_lengths,
    build_date_grid,
    daily_aggregate,
    handle_gaps,
)
from forecasting.features import add_features  # noqa: E402
from forecasting.evaluation import (  # noqa: E402
    mae,
    mape,
    rmse,
    smape,
    temporal_split,
    walk_forward_evaluate,
)
from forecasting.baselines import baseline_seasonal_naive  # noqa: E402
from forecasting.price_baseline import forecast_moving_average  # noqa: E402
from forecasting.series import SeriesConfig, SeriesKey  # noqa: E402


SOURCE = "agmarknet-direct"


def make_grid(values, start="2026-01-01"):
    dates = pd.date_range(start, periods=len(values), freq="D")
    tgt = [v if v is not None else np.nan for v in values]
    return pd.DataFrame(
        {
            "date": dates,
            "target": tgt,
            "value_status": [
                GAP_OBSERVED if not pd.isna(t) else GAP_MISSING
                for t in tgt
            ],
            "modal_price_type": ["reported"] * len(dates),
            "arrival_quantity": [np.nan] * len(dates),
        }
    )


def one_source_raw():
    return pd.DataFrame(
        {
            "arrival_date": [date(2026, 1, 1)],
            "modal_price": [10.0],
            "min_price": [9.0],
            "max_price": [11.0],
            "arrival_quantity": [5.0],
            "modal_price_type": ["reported"],
            "source": [SOURCE],
        }
    )


class TestDateGrid(unittest.TestCase):
    def test_grid_is_continuous_daily_and_sorted(self):
        raw = pd.DataFrame(
            {
                "arrival_date": [date(2026, 1, 5), date(2026, 1, 1)],
                "modal_price": [10.0, 12.0],
                "min_price": [9.0, 11.0],
                "max_price": [11.0, 13.0],
                "arrival_quantity": [np.nan, np.nan],
                "modal_price_type": ["reported", "reported"],
                "source": [SOURCE, SOURCE],
            }
        )
        grid = build_date_grid(raw)
        self.assertEqual(len(grid), 5)
        self.assertTrue(grid["date"].is_monotonic_increasing)
        self.assertEqual(grid["date"].iloc[0], pd.Timestamp("2026-01-01"))
        self.assertEqual(
            int(grid["value_status"].eq(GAP_MISSING).sum()),
            3,
        )

    def test_daily_aggregate_same_agmarknet_source_combines_rows(self):
        raw = pd.DataFrame(
            {
                "arrival_date": [date(2026, 1, 1), date(2026, 1, 1)],
                "modal_price": [10.0, 20.0],
                "min_price": [9.0, 19.0],
                "max_price": [11.0, 21.0],
                "arrival_quantity": [5.0, np.nan],
                "modal_price_type": ["reported", "reported"],
                "source": [SOURCE, SOURCE],
            }
        )
        agg = daily_aggregate(raw)
        self.assertEqual(len(agg), 1)
        self.assertAlmostEqual(agg["modal_price"].iloc[0], 15.0)
        self.assertAlmostEqual(agg["arrival_quantity"].iloc[0], 5.0)
        self.assertEqual(agg["n_sources"].iloc[0], 1)
        self.assertEqual(agg["sources"].iloc[0], "Agmarknet-direct")

    def test_daily_aggregate_rejects_non_agmarknet_source(self):
        raw = one_source_raw()
        raw.loc[0, "source"] = "some-other-source"
        with self.assertRaises(ValueError):
            daily_aggregate(raw)

    def test_traded_quantity_not_mapped_to_arrival_quantity(self):
        from forecasting.dataset import TARGET_ALIASES

        self.assertNotIn("traded_quantity", TARGET_ALIASES)

        with self.assertRaises(ValueError):
            daily_aggregate(
                one_source_raw(),
                target="traded_quantity",
            )

        with self.assertRaises(ValueError):
            SeriesConfig(
                SeriesKey("a", "b", "c", "d"),
                target="traded_quantity",
            ).validate()

    def test_unsupported_target_rejected_in_aggregate(self):
        with self.assertRaises(ValueError):
            daily_aggregate(
                one_source_raw(),
                target="demand_units",
            )

    def test_missing_source_column_rejected(self):
        raw = one_source_raw().drop(columns=["source"])
        with self.assertRaises(ValueError):
            daily_aggregate(raw)


class TestGapHandling(unittest.TestCase):
    def test_short_gap_filled_and_flagged(self):
        out = handle_gaps(
            make_grid([10.0, None, None, 14.0]),
            GapConfig(short_gap_max=3),
        )
        self.assertEqual(
            out["value_status"].tolist(),
            [GAP_OBSERVED, GAP_FILLED, GAP_FILLED, GAP_OBSERVED],
        )
        self.assertEqual(
            out["target"].tolist(),
            [10.0, 10.0, 10.0, 14.0],
        )

    def test_long_gap_preserved_as_missing(self):
        out = handle_gaps(
            make_grid([10.0] + [None] * 5 + [12.0]),
            GapConfig(short_gap_max=2),
        )
        self.assertEqual(
            out["value_status"].tolist(),
            [GAP_OBSERVED] + [GAP_MISSING] * 5 + [GAP_OBSERVED],
        )
        self.assertTrue(out["target"].iloc[1:6].isna().all())

    def test_method_none_preserves_all_missingness(self):
        out = handle_gaps(
            make_grid([1.0, None, None, 2.0]),
            GapConfig(short_gap_max=3, method="none"),
        )
        self.assertEqual(
            out["value_status"].tolist(),
            [GAP_OBSERVED, GAP_MISSING, GAP_MISSING, GAP_OBSERVED],
        )

    def test_missing_run_lengths(self):
        runs = _missing_run_lengths(
            make_grid([1.0, None, None, None, 2.0])["target"].isna()
        )
        self.assertEqual(runs.tolist(), [0, 3, 3, 3, 0])

    def test_observed_imputed_missing_flags_exclusive(self):
        out = handle_gaps(
            make_grid([1.0, None, 2.0, None, None, None, 4.0]),
            GapConfig(short_gap_max=2),
        )
        self.assertEqual(
            set(out["value_status"]),
            {GAP_OBSERVED, GAP_FILLED, GAP_MISSING},
        )


class TestFeatures(unittest.TestCase):
    def setUp(self):
        self.df = make_grid([float(i) for i in range(1, 41)])

    def test_lag_correctness(self):
        out = add_features(self.df)
        for lag in (1, 3, 7, 14, 30):
            col = out[f"lag_{lag}"]
            self.assertTrue(col.iloc[:lag].isna().all())
            pd.testing.assert_series_equal(
                col,
                self.df["target"].shift(lag),
                check_names=False,
            )

    def test_rolling_window_correctness(self):
        out = add_features(self.df)
        y = self.df["target"]
        self.assertAlmostEqual(
            out["rolling_mean_7"].iloc[9],
            y.iloc[3:10].mean(),
        )
        self.assertAlmostEqual(
            out["rolling_std_7"].iloc[9],
            y.iloc[3:10].std(ddof=0),
        )
        self.assertTrue(
            out["rolling_mean_30"].iloc[:29].isna().all()
        )

    def test_momentum_correctness(self):
        out = add_features(self.df)
        y = self.df["target"]
        self.assertAlmostEqual(
            out["change_1"].iloc[5],
            y.iloc[5] - y.iloc[4],
        )
        self.assertAlmostEqual(
            out["change_7"].iloc[10],
            y.iloc[10] - y.iloc[3],
        )
        self.assertAlmostEqual(
            out["pct_change_7"].iloc[10],
            (y.iloc[10] - y.iloc[3]) / y.iloc[3],
        )

    def test_seasonality_columns(self):
        out = add_features(self.df)
        self.assertEqual(out["month"].iloc[0], 1)
        self.assertEqual(out["day_of_week"].iloc[0], 3)
        self.assertEqual(out["day_of_year"].iloc[0], 1)

    def test_target_shifting_and_horizons(self):
        out = add_features(self.df, horizons=[1, 3, 7])
        for h in (1, 3, 7):
            col = out[f"target_{h}d"]
            expected = self.df["target"].shift(-h)
            valid = col.notna()
            pd.testing.assert_series_equal(
                col[valid],
                expected[valid],
                check_names=False,
            )
            self.assertTrue(col.iloc[-h:].isna().all())

    def test_targets_not_manufactured_across_long_gaps(self):
        grid = handle_gaps(
            make_grid([10.0] + [None] * 5 + [12.0]),
            GapConfig(short_gap_max=2),
        )
        out = add_features(grid, horizons=[1, 3])
        self.assertTrue(pd.isna(out["target_1d"].iloc[0]))
        self.assertTrue(pd.isna(out["target_3d"].iloc[0]))
        self.assertFalse(pd.isna(out["target_1d"].iloc[5]))

    def test_arrival_features_when_arrivals_missing(self):
        out = add_features(self.df, include_arrivals=True)
        for col in (
            "arrival_lag_1",
            "arrival_mean_7",
            "arrival_change_7",
            "arrival_vs_mean_30",
        ):
            self.assertIn(col, out.columns)
            self.assertTrue(out[col].isna().all())

    def test_arrival_features_when_present(self):
        df = self.df.copy()
        df["arrival_quantity"] = [float(i * 2) for i in range(len(df))]
        out = add_features(df)
        self.assertAlmostEqual(out["arrival_lag_1"].iloc[1], 0.0)
        self.assertAlmostEqual(out["arrival_lag_7"].iloc[7], 0.0)
        self.assertAlmostEqual(out["arrival_mean_7"].iloc[0], 0.0)

    def test_seasonal_naive_requires_history(self):
        self.assertTrue(
            np.isnan(
                baseline_seasonal_naive(
                    pd.Series([1.0, 2.0, 3.0]),
                    1,
                )
            )
        )


class TestEvaluation(unittest.TestCase):
    def setUp(self):
        self.df = make_grid([10.0 + (i % 5) for i in range(100)])

    def test_metrics(self):
        a = np.array([100.0, 200.0, 300.0])
        p = np.array([110.0, 200.0, 270.0])
        self.assertAlmostEqual(mae(a, p), 40.0 / 3.0)
        self.assertAlmostEqual(
            rmse(a, p),
            np.sqrt((100 + 0 + 900) / 3),
        )
        self.assertAlmostEqual(
            smape(a, p),
            np.mean([10 / 105, 0, 30 / 285]) * 100,
        )
        self.assertTrue(np.isnan(mape(np.array([0.0]), np.array([1.0]))))
        self.assertAlmostEqual(
            mape(np.array([100.0]), np.array([90.0])),
            10.0,
        )

    def test_temporal_split_chronological(self):
        s = temporal_split(
            self.df,
            train_frac=0.7,
            val_frac=0.15,
        )
        self.assertEqual(
            (len(s.train), len(s.validation), len(s.test)),
            (70, 15, 15),
        )
        self.assertTrue(
            s.train["date"].max() < s.validation["date"].min()
        )
        self.assertTrue(
            s.validation["date"].max() < s.test["date"].min()
        )

    def test_temporal_split_invalid_fractions(self):
        with self.assertRaises(ValueError):
            temporal_split(
                self.df,
                train_frac=0.9,
                val_frac=0.2,
            )

    def test_walk_forward_runs_and_is_finite(self):
        self.df["target_1d"] = self.df["target"].shift(-1)
        res = walk_forward_evaluate(
            self.df,
            horizon=1,
            baseline="last_value",
            start_frac=0.8,
        )
        self.assertGreater(res["n_eval"], 0)
        self.assertFalse(np.isnan(res["mae"]))

    def test_insufficient_history_rejected(self):
        short = make_grid([1.0, 2.0, 3.0])
        short["target_1d"] = short["target"].shift(-1)
        res = walk_forward_evaluate(
            short,
            horizon=1,
            baseline="moving_average",
            min_history=10,
            start_frac=0.0,
        )
        self.assertEqual(res["n_eval"], 0)
        self.assertTrue(np.isnan(res["mae"]))

    def test_ma3_uses_last_three_observed_prices(self):
        observed = pd.Series(
            [3500.0, 4000.0, 3700.0]
        )
        predicted = forecast_moving_average(
            observed,
            window=3,
        )
        self.assertAlmostEqual(
            predicted,
            (3500.0 + 4000.0 + 3700.0) / 3.0,
            places=6,
        )


class TestSeriesIdentity(unittest.TestCase):
    def test_variety_grade_are_part_of_identity(self):
        k1 = SeriesKey(
            "Onion", "Maharashtra", "Pune", "Pune Apmc", "Local", "FAQ"
        )
        k2 = SeriesKey(
            "Onion", "Maharashtra", "Pune", "Pune Apmc", "Red", "FAQ"
        )
        k3 = SeriesKey(
            "Onion", "Maharashtra", "Pune", "Pune Apmc", "Local", "Other"
        )
        self.assertNotEqual(k1, k2)
        self.assertNotEqual(k1, k3)

    def test_config_validates_target(self):
        with self.assertRaises(ValueError):
            SeriesConfig(
                SeriesKey("a", "b", "c", "d"),
                target="demand_units",
            ).validate()

    def test_arrival_quantity_target_warns_not_demand(self):
        SeriesConfig(
            SeriesKey("a", "b", "c", "d"),
            target="arrival_quantity",
        ).validate()



class TestSparsitySummary(unittest.TestCase):
    def test_daily_vs_weekly_stats(self):
        dates = [
            date(2026, 1, 5),
            date(2026, 1, 12),
            date(2026, 1, 19),
        ]
        date_range = pd.date_range(
            "2026-01-05",
            "2026-01-25",
            freq="D",
        )
        daily = pd.DataFrame(
            {
                "date": date_range,
                "target": [
                    10.0 if d.date() in dates else np.nan
                    for d in date_range
                ],
            }
        )
        from forecasting.dataset import daily_vs_weekly_summary

        s = daily_vs_weekly_summary(daily)
        self.assertEqual(s["daily_obs"], 3)
        self.assertEqual(s["daily_grid_days"], 21)
        self.assertAlmostEqual(s["daily_density_pct"], 14.3, places=1)
        self.assertEqual(s["total_weeks"], 3)
        self.assertEqual(s["weeks_with_obs"], 3)
        self.assertAlmostEqual(s["weekly_coverage_pct"], 100.0)
        self.assertAlmostEqual(s["median_obs_per_week"], 1.0)


if __name__ == "__main__":
    unittest.main()
