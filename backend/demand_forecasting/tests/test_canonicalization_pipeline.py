"""
Tests for canonicalization integrated into the ingestion pipeline and for
temporal-leakage protection in outlier detection.

Pipeline contract (validator -> storage):
- state/district/market/commodity/variety entering the canonical dataset use
  consistent canonical names,
- the ORIGINAL source spellings are preserved on the record's raw_* fields.

Leakage contract (canonical layer):
- outlier flags in the forecasting dataset are computed causally: the flag of
  a historical point never depends on future observations.
"""

import unittest
import numpy as np
import pandas as pd

from backend.demand_forecasting.data_collector.validator import MandiDataValidator
from backend.demand_forecasting.data_collector.canonical import MandiCanonicalizer


class TestCanonicalizationInPipeline(unittest.TestCase):

    def test_validator_canonicalizes_and_preserves_raw_values(self):
        raw = {
            "state": "orissa",
            "district": "khordha",
            "market": "Bhubaneswar APMC",
            "commodity": "Bhindi",
            "variety": "LOCAL",
            "arrival_date": "28/08/2026",
            "min_price": "1000",
            "modal_price": "1200",
            "max_price": "1400",
        }
        record, _ = MandiDataValidator.validate_and_clean_record(raw, source="test")

        # Canonical values on the main fields...
        self.assertEqual(record.state, "Odisha")
        self.assertEqual(record.market, "Bhubaneswar")
        self.assertEqual(record.commodity, "Bhindi (Ladies Finger)")
        self.assertEqual(record.variety, "Local")
        # ...original source spellings preserved verbatim for provenance.
        self.assertEqual(record.raw_state, "orissa")
        self.assertEqual(record.raw_market, "Bhubaneswar APMC")
        self.assertEqual(record.raw_commodity, "Bhindi")
        self.assertEqual(record.raw_variety, "LOCAL")

    def test_clean_dataframe_preserves_raw_provenance_columns(self):
        df = pd.DataFrame({
            "arrival_date": ["2026-08-27"],
            "state": ["orissa"],
            "state_raw": ["ORISSA"],
            "district": ["Khordha"],
            "market": ["Bhubaneswar APMC"],
            "market_raw": ["Bhubaneswar APMC"],
            "commodity": ["Bhindi"],
            "commodity_raw": ["Bhindi"],
            "variety": ["Local"],
            "min_price": [1000.0],
            "modal_price": [1200.0],
            "max_price": [1400.0],
            "retrieved_at": pd.to_datetime(["2026-08-29"]),
        })
        out = MandiCanonicalizer.clean_and_standardize_dataframe(df)
        self.assertEqual(out.iloc[0]["state"], "Odisha")       # canonicalized
        self.assertEqual(out.iloc[0]["state_raw"], "ORISSA")   # original kept
        self.assertEqual(out.iloc[0]["market_raw"], "Bhubaneswar APMC")
        self.assertEqual(out.iloc[0]["commodity_raw"], "Bhindi")


class TestCausalOutlierDetection(unittest.TestCase):

    def test_future_spike_does_not_change_past_flags(self):
        """LEAKAGE REGRESSION: a spike at the END of the series must not
        change outlier flags of earlier points (the old full-series MAD
        recomputed references using future data)."""
        baseline = [95.0, 100.0, 105.0, 98.0, 102.0, 97.0, 103.0, 99.0,
                    101.0, 96.0, 104.0, 100.0]
        s_without = pd.Series(baseline + [100.0])
        s_with_future_spike = pd.Series(baseline + [10000.0])

        flags_without = MandiCanonicalizer.detect_price_outliers_causal(s_without)
        flags_with = MandiCanonicalizer.detect_price_outliers_causal(s_with_future_spike)

        # All positions except the (unknown) final one must be identical.
        self.assertEqual(flags_without.iloc[:-1].tolist(), flags_with.iloc[:-1].tolist())
        self.assertFalse(flags_without.any())

    def test_prefix_independence_property(self):
        """Flag at index i depends only on observations 0..i."""
        s = pd.Series([100.0, 102.0, 98.0, 500.0, 101.0, 99.0, 103.0,
                       97.0, 100.0, 102.0, 98.0, 101.0, 5000.0, 100.0])
        full_flags = MandiCanonicalizer.detect_price_outliers_causal(s, min_history=5)
        for k in range(5, len(s) + 1):
            prefix_flags = MandiCanonicalizer.detect_price_outliers_causal(
                s.iloc[:k].reset_index(drop=True), min_history=5
            )
            self.assertEqual(
                full_flags.iloc[:k].tolist(),
                prefix_flags.tolist(),
                f"flag for prefix ending at index {k - 1} was influenced by later data",
            )

    def test_extreme_spike_is_flagged_causally(self):
        baseline = [95.0, 100.0, 105.0, 98.0, 102.0, 97.0, 103.0, 99.0,
                    101.0, 96.0, 104.0, 100.0]
        s = pd.Series(baseline + [10000.0])
        flags = MandiCanonicalizer.detect_price_outliers_causal(s)
        self.assertTrue(bool(flags.iloc[-1]))
        self.assertFalse(bool(flags.iloc[:-1].any()))

    def test_insufficient_history_is_never_flagged(self):
        s = pd.Series([1.0, 2.0, 100000.0])
        flags = MandiCanonicalizer.detect_price_outliers_causal(s, min_history=10)
        self.assertFalse(flags.any())


if __name__ == "__main__":
    unittest.main()
