"""Tests for the explicit CURRENT-pressure classification fields.

Covers:
  * _current_pressure_category thresholds (HIGH / NORMAL / LOW / None)
  * _current_pressure_interpretation wording (no "elevated", no "high demand")
  * CURRENT and FORECAST categories remain independent
    (regression: latest_dpi=1.996 -> HIGH while predicted_dpi=1.269 -> NORMAL)
"""
import os
import sys
import unittest
from unittest.mock import patch

_DIR = os.path.dirname(os.path.abspath(__file__))
_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(_DIR)))
_PACKAGE = os.path.dirname(_DIR)  # backend/demand_forecasting
for p in (_PACKAGE, _ROOT):
    if p not in sys.path:
        sys.path.insert(0, p)

from backend.demand_forecasting.forecasting.service import (  # noqa: E402
    _current_pressure_category,
    _current_pressure_interpretation,
)
from backend.demand_forecasting.forecast_service_cli import (  # noqa: E402
    _build_summary_input,
)

# Reuse the shared DemandPressureOutlook fixture from test_cli_summary.
from backend.demand_forecasting.tests.test_cli_summary import _make_dp  # noqa: E402


class TestCurrentPressureCategory(unittest.TestCase):
    """Required threshold matrix for the CURRENT-pressure category."""

    def test_a_above_high_threshold(self):
        self.assertEqual(_current_pressure_category(1.5), "HIGH")

    def test_b_just_above_high_boundary(self):
        self.assertEqual(_current_pressure_category(1.1001), "HIGH")

    def test_c_at_high_boundary_is_normal(self):
        self.assertEqual(_current_pressure_category(1.1), "NORMAL")

    def test_d_at_one_is_normal(self):
        self.assertEqual(_current_pressure_category(1.0), "NORMAL")

    def test_e_at_low_boundary_is_normal(self):
        self.assertEqual(_current_pressure_category(0.9), "NORMAL")

    def test_f_just_below_low_boundary(self):
        self.assertEqual(_current_pressure_category(0.8999), "LOW")

    def test_g_none_is_unavailable(self):
        self.assertIsNone(_current_pressure_category(None))


class TestCurrentPressureInterpretation(unittest.TestCase):
    """Farmer-facing wording requirements."""

    def test_high_wording(self):
        text = _current_pressure_interpretation(1.5)
        self.assertIn("High market pressure", text)

    def test_normal_wording(self):
        text = _current_pressure_interpretation(1.0)
        self.assertIn("Normal market pressure", text)

    def test_low_wording(self):
        text = _current_pressure_interpretation(0.8)
        self.assertIn("Low market pressure", text)

    def test_unavailable_wording(self):
        text = _current_pressure_interpretation(None)
        self.assertIn("unavailable", text.lower())
        self.assertIn("arrival", text.lower())

    def test_no_elevated_or_high_demand_claim(self):
        for v in (1.5, 1.0, 0.8, None):
            text = _current_pressure_interpretation(v).lower()
            self.assertNotIn("elevated", text)
            self.assertNotIn("high demand", text)
            self.assertNotIn("buyer demand", text)


class TestCurrentVsForecastSeparation(unittest.TestCase):
    """Regression: CURRENT and FORECAST fields must be able to differ."""

    def test_current_high_forecast_normal(self):
        dp = _make_dp(latest_dpi=1.996, predicted_dpi=1.269,
                      pressure_score=1.269, pressure_category="NORMAL")
        self.assertEqual(dp.current_pressure_category, "HIGH")
        self.assertEqual(dp.pressure_category, "NORMAL")
        self.assertNotEqual(dp.current_pressure_category,
                            dp.pressure_category)

    def test_summary_input_keeps_current_and_forecast_separate(self):
        dp = _make_dp(latest_dpi=1.996, predicted_dpi=1.269,
                      pressure_score=1.269, pressure_category="NORMAL")
        out = _build_summary_input(dp, {"commodity": "Onion",
                                        "market": "Pune(Pimpri)"}, [7], None)
        self.assertEqual(out["current_conditions"]["pressure_category"],
                         "HIGH")
        self.assertEqual(out["forecast"]["pressure_category"], "NORMAL")
        self.assertIn("High market pressure",
                      out["current_conditions"]["interpretation"])

    def test_summary_input_unavailable_current(self):
        dp = _make_dp(latest_dpi=None, current_pressure_category=None,
                      current_pressure_interpretation=(
                          "Market pressure is unavailable because recent "
                          "arrival data is insufficient."),
                      interpretation=(
                          "Market pressure is unavailable because recent "
                          "arrival data is insufficient."))
        out = _build_summary_input(dp, {"commodity": "Onion",
                                        "market": "Pune(Pimpri)"}, [7], None)
        self.assertIsNone(out["current_conditions"]["pressure_category"])
        self.assertIn("unavailable",
                      out["current_conditions"]["interpretation"].lower())

    def test_summary_input_has_no_numeric_pressure_values(self):
        dp = _make_dp(latest_dpi=1.996, predicted_dpi=1.269)
        out = _build_summary_input(dp, {"commodity": "Onion",
                                        "market": "Pune(Pimpri)"}, [7], None)
        flat = str(out).lower()
        for banned in ("1.996", "1.269", "dpi", "pressure_score"):
            self.assertNotIn(banned, flat)


if __name__ == "__main__":
    unittest.main()
