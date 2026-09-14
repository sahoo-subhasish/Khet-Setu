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
    DemandPressureOutlook,
    _current_pressure_category,
    _current_pressure_interpretation,
)


def _make_dp(**overrides):
    """Build a minimal DemandPressureOutlook for testing."""
    base = dict(
        as_of_date="2026-09-05",
        latest_dpi=1.996,
        interpretation=(
            "High market pressure: prices are relatively high "
            "compared with recent market arrivals."
        ),
        current_pressure_category="HIGH",
        current_pressure_interpretation=(
            "High market pressure: prices are relatively high "
            "compared with recent market arrivals."
        ),
        horizon_days=7,
        predicted_dpi=1.269,
        predicted_target_date="2026-09-12",
        dpi_defined_days=2554,
        latest_arrival_date="2026-09-05",
        dpi_staleness_days=0,
        dpi_is_current=True,
        pressure_score=1.269,
        pressure_category="NORMAL",
    )
    base.update(overrides)
    return DemandPressureOutlook(**base)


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


if __name__ == "__main__":
    unittest.main()
