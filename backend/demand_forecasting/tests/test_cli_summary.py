"""Tests for the farmer-friendly summarizer integration in the forecast CLI.

Verifies that the CLI attaches a summary to the payload after the
forecast succeeds, and that a summarizer failure never fails the forecast.
"""
import os
import sys
import time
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
        interpretation=(
            "High market pressure: prices are relatively high compared "
            "with recent market arrivals."
        ),
        current_pressure_category="HIGH",
        current_pressure_interpretation=(
            "High market pressure: prices are relatively high compared "
            "with recent market arrivals."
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


class TestBuildSummaryInput(unittest.TestCase):
    """_build_summary_input builds a flat, numerics-free summary input."""

    ARR = {
        "latest_observed": {"quantity": 1234.0, "date": "2026-09-05"},
        "forecast": [{"date": "2026-09-06", "expected_quantity": 1180.0}],
        "direction": "decreasing",
        "is_current": True,
        "staleness_days": 0,
    }

    def test_arrival_info_included(self):
        dp = _make_dp(latest_dpi=1.996, predicted_dpi=1.269)
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        out = _build_summary_input(dp, data, [7], self.ARR)
        self.assertEqual(out["arrivals"]["latest_observed"]["quantity"], 1234.0)
        self.assertEqual(
            out["arrivals"]["expected_tomorrow"]["expected_quantity"], 1180.0)
        self.assertEqual(out["arrivals"]["direction"], "decreasing")

    def test_no_numeric_pressure_values_in_input(self):
        dp = _make_dp(latest_dpi=1.996, predicted_dpi=1.269)
        out = _build_summary_input(dp, {"commodity": "Onion",
                                        "market": "Pune(Pimpri)"}, [7], self.ARR)
        flat = str(out)
        for banned in ("1.996", "1.269", "dpi", "pressure_score"):
            self.assertNotIn(banned, flat.lower())

    def test_no_price_forecast_information_in_input(self):
        dp = _make_dp()
        out = _build_summary_input(dp, {"commodity": "Onion",
                                        "market": "Pune(Pimpri)"}, [7], None)
        flat = str(out).lower()
        # No price-forecast blocks or numeric price values may reach the
        # summarizer; descriptive pressure wording (e.g. "price above its
        # 30-day norm") is allowed.
        for banned in ("price_forecast", "predicted_price", "rs", "₹"):
            self.assertNotIn(banned, flat)

    def test_null_arrivals_handled(self):
        dp = _make_dp()
        out = _build_summary_input(dp, {"commodity": "Onion",
                                        "market": "Pune(Pimpri)"}, [7], None)
        self.assertIsNone(out["arrivals"]["latest_observed"])
        self.assertIsNone(out["arrivals"]["expected_tomorrow"])


class TestAttachSummary(unittest.TestCase):
    """_attach_summary attaches the farmer-friendly summary to the payload."""

    def _payload(self):
        return {
            "success": True,
            "demand_pressure": {
                "as_of_date": "2026-09-05",
                "latest_dpi": 1.996,
                "interpretation": (
                    "High market pressure: prices are relatively high "
                    "compared with recent market arrivals."
                ),
                "current_pressure_category": "HIGH",
                "current_pressure_interpretation": (
                    "High market pressure: prices are relatively high "
                    "compared with recent market arrivals."
                ),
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
        _attach_summary(payload, data, [7], None)
        self.assertEqual(
    payload["summary"],
    "Market demand pressure is expected to decrease."
)
        mock_summarize.assert_called_once()
        call_args = mock_summarize.call_args
        self.assertEqual(call_args.kwargs.get("lang"), "english")
        self.assertEqual(call_args.args[0]["forecast"]["pressure_category"], "NORMAL")
        self.assertEqual(
            call_args.args[0]["current_conditions"]["pressure_category"],
            "HIGH")

    @patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure")
    def test_summary_none_on_failure(self, mock_summarize):
        mock_summarize.side_effect = RuntimeError("LLM unavailable")
        payload = self._payload()
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        _attach_summary(payload, data, [7], None)
        self.assertIsNone(payload["summary"])

    @patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure")
    def test_summary_none_on_timeout(self, mock_summarize):
        """A summarizer timeout must not fail the forecast: summary=null
        and the request still returns successfully."""
        mock_summarize.side_effect = TimeoutError("Summarizer timed out")
        payload = self._payload()
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        # Must not raise; forecast payload survives with a null summary.
        _attach_summary(payload, data, [7], None)
        self.assertIsNone(payload["summary"])
        self.assertTrue(payload["success"])
        self.assertIsNotNone(payload["demand_pressure"])

    def test_no_demand_pressure_yields_none_summary(self):
        payload = {"success": True}
        data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
        _attach_summary(payload, data, [7], None)
        self.assertIsNone(payload["summary"])

    def test_language_defaults_to_english(self):
        with patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure") as mock:
            mock.return_value = "summary"
            payload = self._payload()
            data = {"commodity": "Onion", "market": "Pune(Pimpri)"}
            _attach_summary(payload, data, [7], None)
            mock.assert_called_once()
            self.assertEqual(mock.call_args.kwargs.get("lang"), "english")

    def test_language_from_request(self):
        with patch("backend.demand_forecasting.forecast_service_cli.summarize_market_pressure") as mock:
            mock.return_value = "resume"
            payload = self._payload()
            data = {"commodity": "Onion", "market": "Pune(Pimpri)", "lang": "hindi"}
            _attach_summary(payload, data, [7], None)
            mock.assert_called_once()
            self.assertEqual(mock.call_args.kwargs.get("lang"), "hindi")


class TestSummarizerTimeout(unittest.TestCase):
    """Verify the HARD timeout around the LLM call in summarizer.py."""

    def test_hard_timeout_raises_instead_of_blocking(self):
        # A chain whose invoke() blocks forever must be cut off by the
        # thread-based timeout, not hang the caller.
        from backend.demand_forecasting import summarizer

        class _BlockingChain:
            def invoke(self, payload):
                while True:
                    time.sleep(0.1)

        class _FakeTemplate:
            def __or__(self, _other):
                return _BlockingChain()

        with patch.object(summarizer, "create_model", return_value=object()):
            with patch.object(summarizer, "promptTemplate", _FakeTemplate()):
                start = time.monotonic()
                with self.assertRaises(TimeoutError):
                    summarizer.summarize_market_pressure(
                        {"commodity": "Onion"}, lang="english",
                        timeout_seconds=0.5)
                elapsed = time.monotonic() - start
                # Must return promptly, well before any unbounded block.
                self.assertLess(elapsed, 5.0)

    def test_creates_model_with_request_timeout(self):
        from backend.demand_forecasting import summarizer
        with patch.object(summarizer, "create_model") as mock_model:
            mock_model.return_value = object()
            with patch.object(summarizer, "promptTemplate") as mock_tpl:
                mock_chain = mock_tpl.__or__.return_value
                mock_chain.invoke.return_value.content = "ok"
                result = summarizer.summarize_market_pressure(
                    {"commodity": "Onion"}, lang="english", timeout_seconds=42.0)
                self.assertEqual(result, "ok")
                # create_model must receive the timeout so the HTTP layer is
                # also bounded (request_timeout) -- belt and suspenders.
                self.assertIn("request_timeout",
                              mock_model.call_args.kwargs)
                self.assertEqual(mock_model.call_args.kwargs["request_timeout"],
                                 42.0)


if __name__ == "__main__":
    unittest.main()
