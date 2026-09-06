"""Tests for the farmer-friendly summarizer integration in the forecast CLI.

Verifies that the CLI attaches a summary to the payload after the
forecast succeeds, and that a summarizer failure never fails the forecast.
"""
import os
import sys
import unittest
from unittest.mock import patch

# Make the package importable regardless of CWD.
_DIR = os.path.dirname(os.path.abspath(__file__))
if _DIR not in sys.path:
    sys.path.insert(0, _DIR)

from backend.demand_forecasting.forecast_service_cli import (  # noqa: E402
    _attach_summary,
    _build_summary_input,
)
from backend.demand_forecasting.forecasting.service import (  # noqa: E402
    DemandPressureOutlook,
)


def _make_dp(**overrides):
    """Build a minimal DemandPressureOutlook for testing."""
    base = dict(
        as_of_date="2026-09-05",
        latest_dpi=1.996,
        interpretation="elevated (DPI > 1.1): price above its 30-day norm relative to supply",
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


class TestBuildSummaryInput(unittest.TestCase):
    """_build_summary_input transforms the outlook into the flat format."""

    def test_change_direction_decreasing(self):
        dp = _make_dp(latest_dpi=1.996, predicted_dpi=1.269)
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        out = _build_summary_input(dp, data, [1, 3, 7])
        self.assertEqual(out["change"]["direction"], "decreasing")
        self.assertAlmostEqual(out["change"]["absolute_change"], -0.727, places=2)
        self.assertAlmostEqual(out["change"]["percentage_change"], -36.4, places=0)

    def test_change_direction_increasing(self):
        dp = _make_dp(latest_dpi=1.0, predicted_dpi=1.5)
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        out = _build_summary_input(dp, data, [7])
        self.assertEqual(out["change"]["direction"], "increasing")
        self.assertAlmostEqual(out["change"]["absolute_change"], 0.5, places=2)

    def test_change_direction_stable(self):
        dp = _make_dp(latest_dpi=1.5, predicted_dpi=1.5)
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        out = _build_summary_input(dp, data, [1])
        self.assertEqual(out["change"]["direction"], "stable")
        self.assertEqual(out["change"]["absolute_change"], 0.0)

    def test_null_dpi_yields_no_change(self):
        dp = _make_dp(latest_dpi=None, predicted_dpi=None)
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        out = _build_summary_input(dp, data, [7])
        self.assertEqual(out["change"]["direction"], "stable")
        self.assertIsNone(out["current_conditions"]["dpi"])


class TestAttachSummary(unittest.TestCase):
    """_attach_summary attaches the farmer-friendly summary to the payload."""

    def _payload(self):
        return {
            "success": True,
            "demand_pressure": {
                "as_of_date": "2026-09-05",
                "latest_dpi": 1.996,
                "interpretation": "elevated",
                "horizon_days": 7,
                "predicted_dpi": 1.269,
                "predicted_target_date": "2026-09-12",
                "dpi_defined_days": 2554,
                "latest_arrival_date": "2026-09-05",
                "dpi_staleness_days": 0,
                "dpi_is_current": True,
                "pressure_score": 1.269,
                "pressure_category": "NORMAL",
            },
        }

    @patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure")
    def test_summary_attached_on_success(self, mock_summarize):
        mock_summarize.return_value = "Market demand pressure is expected to decrease."
        payload = self._payload()
        data = {"commodity": "Onion", "market": "Pune(Pimpri)", "lang": "english"}
        _attach_summary(payload, data, [7])
        self.assertEqual(
    payload["summary"],
    "Market demand pressure is expected to decrease."
)
        mock_summarize.assert_called_once()
        call_args = mock_summarize.call_args
        self.assertEqual(call_args.kwargs.get("lang"), "english")
        self.assertEqual(call_args.args[0]["change"]["direction"], "decreasing")

    @patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure")
    def test_summary_none_on_failure(self, mock_summarize):
        mock_summarize.side_effect = RuntimeError("LLM unavailable")
        payload = self._payload()
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        _attach_summary(payload, data, [7])
        self.assertIsNone(payload["summary"])

    def test_no_demand_pressure_yields_none_summary(self):
        payload = {"success": True}
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        _attach_summary(payload, data, [7])
        self.assertIsNone(payload["summary"])

    def test_language_defaults_to_english(self):
        with patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure") as mock:
            mock.return_value = "summary"
            payload = self._payload()
            data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
            _attach_summary(payload, data, [7])
            mock.assert_called_once()
            self.assertEqual(mock.call_args.kwargs.get("lang"), "english")

    def test_language_from_request(self):
        with patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure") as mock:
            mock.return_value = "resume"
            payload = self._payload()
            data = {"commodity": "Onion", "market": "Pune(Pimpri)", "lang": "hindi"}
            _attach_summary(payload, data, [7])
            mock.assert_called_once()
            self.assertEqual(mock.call_args.kwargs.get("lang"), "hindi")


if __name__ == "__main__":
    unittest.main()
