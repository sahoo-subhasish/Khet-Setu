"""Focused tests: source-overlap audit + deterministic merge rule."""

import os
import sys
import unittest

import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.demand_forecasting.forecasting.source_audit import (  # noqa: E402
    coverage_by_year, merge_sources, overlap_comparison,
)


def _row(date, modal, qty, source):
    return {"arrival_date": pd.Timestamp(date), "min_price": modal - 100,
            "modal_price": modal, "max_price": modal + 100,
            "arrival_quantity": qty, "modal_price_type": "reported",
            "source": source}


def _ceda():
    return pd.DataFrame([
        _row("2024-01-01", 1000, 2.0, "Agmarknet-CEDA"),
        _row("2024-01-02", 1100, 2.5, "Agmarknet-CEDA"),   # agrees
        _row("2024-01-03", 1200, 3.0, "Agmarknet-CEDA"),   # ceda-only date
    ])


def _agmark():
    return pd.DataFrame([
        _row("2024-01-01", 1000, 2.0, "Agmarknet-direct"),  # overlap, agrees
        _row("2024-01-02", 1600, 5.0, "Agmarknet-direct"),  # overlap, disagrees
        _row("2024-01-05", 1500, 4.0, "Agmarknet-direct"),  # agmark-only date
    ])


class TestOverlapComparison(unittest.TestCase):
    def test_overlap_stats(self):
        res = overlap_comparison(_ceda(), _agmark())
        self.assertEqual(res["n_overlap"], 2)
        m = res["modal_price"]
        self.assertEqual(m["n_compared"], 2)
        self.assertEqual(m["n_exact_within_1pct"], 1)  # only 2024-01-01
        self.assertGreater(m["mean_abs_diff"], 0)
        a = res["arrival_quantity"]
        self.assertEqual(a["n_compared"], 2)


class TestMergeRule(unittest.TestCase):
    def test_preferred_wins_no_overwrite_fill_only(self):
        merged = merge_sources(_ceda(), _agmark(), preferred="b")
        self.assertEqual(len(merged), 4)  # union of dates
        by_date = {str(r.arrival_date.date()): r for _, r in merged.iterrows()}
        # preferred (agmarknet) row kept verbatim even where CEDA disagrees
        self.assertEqual(by_date["2024-01-02"]["modal_price"], 1600)
        self.assertEqual(by_date["2024-01-02"]["source"], "Agmarknet-direct")
        # ceda-only date filled from CEDA, provenance preserved
        self.assertEqual(by_date["2024-01-03"]["modal_price"], 1200)
        self.assertEqual(by_date["2024-01-03"]["source"], "Agmarknet-CEDA")

    def test_preferred_a_variant(self):
        merged = merge_sources(_ceda(), _agmark(), preferred="a")
        by_date = {str(r.arrival_date.date()): r for _, r in merged.iterrows()}
        self.assertEqual(by_date["2024-01-02"]["modal_price"], 1100)
        self.assertEqual(by_date["2024-01-02"]["source"], "Agmarknet-CEDA")
        self.assertEqual(by_date["2024-01-05"]["source"], "Agmarknet-direct")

    def test_no_averaging_and_no_duplicate_dates(self):
        merged = merge_sources(_ceda(), _agmark(), preferred="b")
        self.assertFalse(merged["arrival_date"].duplicated().any())
        self.assertNotIn(1350.0, merged["modal_price"].tolist())


class TestCoverage(unittest.TestCase):
    def test_coverage_by_year_union(self):
        df = pd.concat([_ceda(), _agmark()], ignore_index=True)
        cov = coverage_by_year(df)
        self.assertEqual(len(cov), 1)
        self.assertEqual(cov.iloc[0]["union_dates"], 4)
        self.assertIn("Agmarknet-CEDA", cov.columns)


if __name__ == "__main__":
    unittest.main()
