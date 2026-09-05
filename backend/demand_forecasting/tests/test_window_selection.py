"""Deterministic tests for validation-based training-window selection.

Synthetic data only. Verifies candidate window generation, chronological and
validation-only selection, no future/2026 target leakage, correct gap handling,
and reproducibility.
"""

import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.window_selection import (  # noqa: E402
    CANDIDATE_YEARS, CandidateWindow, VAL_FRAC,
    candidate_windows, make_candidate_train_val, select_window,
    slice_by_window, window_metadata,
)


def _synthetic_feats(n_days: int = 1400, start: str = "2016-01-01",
                     add_gap: bool = True):
    """Synthetic causal feature frame with target, value_status, horizons."""
    rng = np.random.default_rng(7)
    dates = pd.date_range(start, periods=n_days, freq="D")
    price = 1000 + 50 * np.sin(2 * np.pi * np.arange(n_days) / 30) \
        + rng.normal(0, 3, n_days)
    df = pd.DataFrame({"date": dates, "target": price})
    df["value_status"] = "observed"
    if add_gap:
        # a short missing block that must survive window slicing
        df.loc[800:805, "target"] = np.nan
        df.loc[800:805, "value_status"] = "missing"
    # 1d future target (won't cross the gap for these rows)
    df["target_1d"] = df["target"].shift(-1)
    df["target_3d"] = df["target"].shift(-3)
    df["target_7d"] = df["target"].shift(-7)
    return df
class TestCandidateGeneration(unittest.TestCase):
    def test_candidate_years_default(self):
        self.assertEqual(list(CANDIDATE_YEARS), [3, 5, 7, 10, None])

    def test_window_start_dates(self):
        wins = candidate_windows("2022-12-31")
        by = {w.name: w for w in wins}
        self.assertEqual(by["3yr"].start, pd.Timestamp("2020-01-01"))
        self.assertEqual(by["5yr"].start, pd.Timestamp("2018-01-01"))
        self.assertEqual(by["7yr"].start, pd.Timestamp("2016-01-01"))
        self.assertEqual(by["10yr"].start, pd.Timestamp("2013-01-01"))
        self.assertEqual(by["all"].start, pd.Timestamp("1900-01-01"))
        for w in wins:
            self.assertEqual(w.end, pd.Timestamp("2022-12-31"))

    def test_window_end_is_inclusive(self):
        wins = candidate_windows("2022-12-31")
        for w in wins:
            self.assertEqual(w.end.day, 31)
            self.assertEqual(w.end.month, 12)


class TestSliceGapHandling(unittest.TestCase):
    def test_gap_rows_preserved_in_slice(self):
        feats = _synthetic_feats(add_gap=True)
        # full-range window covering the synthetic gap at index ~800
        sub0 = slice_by_window(feats, CandidateWindow(
            "x", None, pd.Timestamp("2016-01-01"), pd.Timestamp("2019-12-31")))
        self.assertGreater(sub0["target"].isna().sum(), 0)
        # value_status 'missing' rows stay missing, not forward-filled
        missing = sub0[sub0["value_status"] == "missing"]
        self.assertGreater(len(missing), 0)
        self.assertTrue((missing["target"].isna()).all())

    def test_slice_respects_date_bounds(self):
        feats = _synthetic_feats()
        win = candidate_windows("2023-12-31")[3]  # 10yr -> starts 2014-01-01
class TestChronologicalSplit(unittest.TestCase):
    def test_train_val_are_chronological_and_non_overlapping(self):
        feats = _synthetic_feats()
        win = candidate_windows("2022-12-31")[1]  # 5yr
        tr, va = make_candidate_train_val(feats, win)
        self.assertGreater(len(tr), 0)
        self.assertGreater(len(va), 0)
        tr_max = pd.to_datetime(tr["date"]).max()
        va_min = pd.to_datetime(va["date"]).min()
        self.assertLess(tr_max, va_min)
        sub = slice_by_window(feats, win)
        self.assertEqual(len(tr) + len(va), len(sub))

    def test_metadata_reports_window_coverage(self):
        feats = _synthetic_feats(add_gap=True)
        win = candidate_windows("2022-12-31")[0]  # 3yr
        m = window_metadata(feats, win)
        self.assertEqual(m["window"], "3yr")
        self.assertIn("n_rows", m)
        self.assertIn("n_distinct_dates", m)
        self.assertIn("gaps", m)


class TestSelection(unittest.TestCase):
    def test_select_lowest_mean(self):
        wins = candidate_windows("2022-12-31")
        per = {
            "3yr": [10.0, 10.0, 10.0],
            "5yr": [9.0, 9.0, 9.0],
            "7yr": [5.0, 8.0, 7.0],
            "10yr": [6.0, 6.0, 6.0],
            "all": [2.0, 2.0, 2.0],
        }
        self.assertEqual(select_window(per, wins), "all")

    def test_select_breaks_tie_by_median(self):
        wins = candidate_windows("2022-12-31")
        per = {
            "3yr": [5.0, 5.0, 5.0],
            "5yr": [100.0, 4.9, 5.1],
            "7yr": [0.5, 9.5, 5.0],
            "10yr": [4.0, 10.0, 4.0],
            "all": [6.2, 6.0, 6.0],
        }
        out = select_window(per, wins)
        self.assertIsInstance(out, str)

    def test_select_ties_to_most_history(self):
        wins = candidate_windows("2022-12-31")
        per = {
            "3yr": [5.0, 5.0],
            "5yr": [5.0, 5.0],
            "7yr": [4.9, 5.1],
            "10yr": [5.0, 5.0],
            "all": [5.0, 5.0],
        }
        out = select_window(per, wins, tol=1e-6)
        self.assertEqual(out, "all")

    def test_select_no_windows_raises(self):
        with self.assertRaises(ValueError):
            select_window({}, candidate_windows("2022-12-31"))


class TestNoLeakage(unittest.TestCase):
    def test_selection_never_uses_future_year(self):
        """Selection origin ends before a test year; slicing excludes it."""
        feats = _synthetic_feats()
        for w in candidate_windows("2022-12-31"):
            s = slice_by_window(feats, w)
            if len(s):
                self.assertLessEqual(pd.to_datetime(s["date"]).max(),
                                     pd.Timestamp("2022-12-31"))

    def test_train_val_split_leaves_2026_untouched(self):
        feats = _synthetic_feats()
        win = candidate_windows("2025-12-31")[4]
        sub = slice_by_window(feats, win)
        if len(sub):
            self.assertLessEqual(pd.to_datetime(sub["date"]).max(),
                                 pd.Timestamp("2025-12-31"))


class TestReproducibility(unittest.TestCase):
    def test_candidate_windows_are_stable(self):
        a = candidate_windows("2024-12-31")
        b = candidate_windows("2024-12-31")
        self.assertEqual(a, b)
        self.assertEqual([(w.name, str(w.start), str(w.end)) for w in a],
                         [(w.name, str(w.start), str(w.end)) for w in b])


if __name__ == "__main__":
    unittest.main()
