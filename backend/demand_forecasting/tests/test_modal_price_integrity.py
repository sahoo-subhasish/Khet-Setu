"""
Regression tests for modal price integrity.

Historical bug: the validator silently fabricated a modal price as
(min_price + max_price) / 2 when the source did not report one, storing the
midpoint as if it were a source-reported value. These tests pin the new
contract:

- source-reported modal price  -> modal_price set, modal_price_type="reported"
- missing modal price          -> modal_price None, modal_price_type="missing"
- imputed/estimated modal price -> ONLY in the canonicalization layer,
                                  modal_price_type="imputed"
"""

import unittest
import numpy as np
import pandas as pd

from backend.demand_forecasting.data_collector.validator import MandiDataValidator
from backend.demand_forecasting.data_collector.canonical import MandiCanonicalizer
from backend.demand_forecasting.data_collector.models import MandiRecord


def _raw_without_modal():
    return {
        "state": "Punjab",
        "district": "Ludhiana",
        "market": "Ludhiana",
        "commodity": "Wheat",
        "variety": "Dara",
        "arrival_date": "2026-08-28",
        "min_price": "2200",
        "max_price": "2600",
        # no modal_price / p_modal key at all
    }


class TestNoModalPriceFabrication(unittest.TestCase):

    def test_missing_modal_stays_missing(self):
        record, is_anomaly = MandiDataValidator.validate_and_clean_record(
            _raw_without_modal(), source="test"
        )
        self.assertIsNotNone(record)
        self.assertFalse(is_anomaly)
        self.assertIsNone(record.modal_price)
        self.assertEqual(record.modal_price_type, "missing")

    def test_old_midpoint_value_is_not_written(self):
        """The old bug produced modal=2400.0 = (2200+2600)/2. It must stay None."""
        record, _ = MandiDataValidator.validate_and_clean_record(
            _raw_without_modal(), source="test"
        )
        self.assertNotEqual(record.modal_price, 2400.0)
        self.assertIsNone(record.modal_price)

    def test_reported_modal_marked_reported(self):
        raw = _raw_without_modal()
        raw["modal_price"] = "2450"
        record, _ = MandiDataValidator.validate_and_clean_record(raw, source="test")
        self.assertEqual(record.modal_price, 2450.0)
        self.assertEqual(record.modal_price_type, "reported")

    def test_model_default_is_reported(self):
        rec = MandiRecord(
            arrival_date="2026-08-28", state="A", district="B", market="C",
            commodity="D", modal_price=100.0,
        )
        self.assertEqual(rec.modal_price_type, "reported")


class TestCanonicalImputationLabelling(unittest.TestCase):
    """The canonical layer MAY impute, but only with an explicit label."""

    def _df(self):
        # Three DISTINCT markets so the dedupe step keeps every row.
        return pd.DataFrame({
            "arrival_date": ["2026-08-27"] * 3,
            "state": ["Punjab"] * 3,
            "district": ["Ludhiana"] * 3,
            "market": ["M1", "M2", "M3"],
            "commodity": ["Wheat"] * 3,
            "variety": ["Dara"] * 3,
            "min_price": [2200.0, 1000.0, np.nan],
            "modal_price": [2450.0, np.nan, np.nan],  # reported, imputable, truly missing
            "max_price": [2600.0, 1400.0, np.nan],
            "retrieved_at": pd.to_datetime(["2026-08-29"] * 3),
        })

    def test_imputed_values_are_labelled(self):
        out = MandiCanonicalizer.clean_and_standardize_dataframe(self._df())
        types = dict(zip(out["modal_price"].fillna(-1), out["modal_price_type"]))
        self.assertEqual(types[2450.0], "reported")
        self.assertEqual(types[1200.0], "imputed")  # (1000+1400)/2
        self.assertEqual(types[-1], "missing")      # no min/max -> stays missing

    def test_imputation_order_is_deterministic(self):
        out1 = MandiCanonicalizer.clean_and_standardize_dataframe(self._df())
        out2 = MandiCanonicalizer.clean_and_standardize_dataframe(self._df())
        self.assertEqual(out1["modal_price_type"].tolist(), out2["modal_price_type"].tolist())


if __name__ == "__main__":
    unittest.main()
