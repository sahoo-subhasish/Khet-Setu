"""Tests for AGMARKNET-direct pressure artifact resolution."""

from __future__ import annotations

import os
import unittest

from forecasting.pressure_artifacts import (
    market_key,
    pressure_artifact_dir,
    pressure_artifact_path,
)


class TestPressureArtifacts(unittest.TestCase):
    def test_market_key_normalizes_punctuation_and_spaces(self):
        self.assertEqual(
            market_key("Pune(Pimpri)"),
            "punepimpri",
        )

        self.assertEqual(
            market_key("Pune Pimpri"),
            "punepimpri",
        )

        self.assertEqual(
            market_key(" pune pimpri "),
            "punepimpri",
        )

    def test_market_key_for_normal_market(self):
        self.assertEqual(
            market_key("Lasalgaon"),
            "lasalgaon",
        )

    def test_empty_market_rejected(self):
        with self.assertRaises(ValueError):
            market_key("")

        with self.assertRaises(ValueError):
            market_key("!!!")

    def test_pressure_artifact_directory(self):
        result = pressure_artifact_dir(
            "data",
            "Pune(Pimpri)",
        )

        expected = os.path.join(
            "data",
            "pressure",
            "punepimpri",
        )

        self.assertEqual(
            result,
            expected,
        )

    def test_pressure_artifact_path(self):
        result = pressure_artifact_path(
            "data",
            "Pune(Pimpri)",
            7,
        )

        expected = os.path.join(
            "data",
            "pressure",
            "punepimpri",
            "_gbt_pressure_h7.joblib",
        )

        self.assertEqual(
            result,
            expected,
        )

    def test_different_markets_get_different_paths(self):
        pune = pressure_artifact_path(
            "data",
            "Pune(Pimpri)",
            7,
        )

        nashik = pressure_artifact_path(
            "data",
            "Nashik",
            7,
        )

        self.assertNotEqual(
            pune,
            nashik,
        )

    def test_no_legacy_fallback_argument_exists(self):
        with self.assertRaises(TypeError):
            pressure_artifact_path(
                "data",
                "Pune(Pimpri)",
                7,
                legacy_fmt="data/_old.joblib",
            )


if __name__ == "__main__":
    unittest.main()