"""Market-scoped Market Demand Pressure artifact resolution tests.

Pure unit tests: no model training, no AGMARKNET downloads, no LLM calls.
Covers the safe market key, market-scoped artifact path resolution with the
Pune(Pimpri) legacy fallback, and the preservation of series-identity
protections for other markets.
"""

import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.pressure_artifacts import (
    LEGACY_FALLBACK_KEYS,
    market_key,
    pressure_artifact_dir,
    pressure_artifact_path,
)
from forecasting.service import (
    ForecastService,
    ModelNotAvailableError,
    SeriesIdentifier,
    SeriesMismatchError,
)


def _ident(market="Pune(Pimpri)", district="Pune"):
    return SeriesIdentifier(commodity="Onion", state="Maharashtra",
                            district=district, market=market,
                            variety="All", grade="All")


class TestMarketKey(unittest.TestCase):
    def test_equivalent_spellings_share_key(self):
        self.assertEqual(market_key("Pune(Pimpri)"), "punepimpri")
        self.assertEqual(market_key("Pune Pimpri"), "punepimpri")
        self.assertEqual(market_key("  pune (pimpri) "), "punepimpri")

    def test_distinct_markets_distinct_keys(self):
        self.assertNotEqual(market_key("Lasalgaon"), market_key("Pune(Pimpri)"))
        self.assertEqual(market_key("Lasalgaon"), "lasalgaon")

    def test_key_is_filesystem_safe(self):
        for hostile in ("../evil", "..\\evil", "a/b/c", "!!"):
            try:
                key = market_key(hostile)
            except ValueError:
                continue  # names reducing to nothing are rejected outright
            self.assertTrue(key)
            self.assertEqual(key, os.path.basename(key))
            self.assertNotIn("..", key)

    def test_empty_market_rejected(self):
        with self.assertRaises(ValueError):
            market_key("   ")
        with self.assertRaises(ValueError):
            market_key("///")



class TestArtifactPathResolution(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.data_dir = self._tmp.name
        self.legacy_fmt = os.path.join(self.data_dir,
                                       "_gbt_pressure_h{h}.joblib")

    def tearDown(self):
        self._tmp.cleanup()

    def _make(self, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(b"stub")

    def test_pune_falls_back_to_legacy_production_artifact(self):
        legacy = self.legacy_fmt.format(h=1)
        self._make(legacy)
        got = pressure_artifact_path(self.data_dir, "Pune(Pimpri)", 1,
                                     legacy_fmt=self.legacy_fmt)
        self.assertEqual(os.path.abspath(got), os.path.abspath(legacy))

    def test_pune_spelling_variants_use_same_fallback(self):
        legacy = self.legacy_fmt.format(h=3)
        self._make(legacy)
        for spelling in ("Pune(Pimpri)", "Pune Pimpri", "pune pimpri"):
            self.assertEqual(
                os.path.abspath(pressure_artifact_path(
                    self.data_dir, spelling, 3, legacy_fmt=self.legacy_fmt)),
                os.path.abspath(legacy))

    def test_pune_scoped_artifact_takes_precedence_over_legacy(self):
        scoped = os.path.join(self.data_dir, "pressure", "punepimpri",
                              "_gbt_pressure_h1.joblib")
        legacy = self.legacy_fmt.format(h=1)
        self._make(scoped)
        self._make(legacy)
        got = pressure_artifact_path(self.data_dir, "Pune(Pimpri)", 1,
                                     legacy_fmt=self.legacy_fmt)
        self.assertEqual(os.path.abspath(got), os.path.abspath(scoped))

    def test_lasalgaon_resolves_to_distinct_scoped_path(self):
        got = pressure_artifact_path(self.data_dir, "Lasalgaon", 1,
                                     legacy_fmt=self.legacy_fmt)
        self.assertEqual(
            os.path.normcase(got),
            os.path.normcase(os.path.join(
                self.data_dir, "pressure", "lasalgaon",
                "_gbt_pressure_h1.joblib")))

    def test_lasalgaon_never_resolves_to_pune_artifact(self):
        for h in (1, 3, 7):
            self._make(self.legacy_fmt.format(h=h))
        for h in (1, 3, 7):
            got = pressure_artifact_path(self.data_dir, "Lasalgaon", h,
                                         legacy_fmt=self.legacy_fmt)
            self.assertNotEqual(
                os.path.normcase(got),
                os.path.normcase(self.legacy_fmt.format(h=h)))
            self.assertFalse(os.path.exists(got))
        self.assertNotIn("lasalgaon", LEGACY_FALLBACK_KEYS)

    def test_lasalgaon_key_ignores_district(self):
        # Scoping is keyed on MARKET only; Nashik/Pune distinction is
        # enforced by series-label validation (TestSeriesIdentityProtection).
        self.assertEqual(
            pressure_artifact_dir(self.data_dir, "Lasalgaon"),
            pressure_artifact_dir(self.data_dir, "lasal gaon"))



class TestSeriesIdentityProtection(unittest.TestCase):
    def test_missing_lasalgaon_artifact_raises_model_not_available(self):
        # No artifact anywhere: load must raise ModelNotAvailable, i.e.
        # pressure-unavailable semantics (never a cross-market fallback).
        with tempfile.TemporaryDirectory() as tmp:
            missing = os.path.join(tmp, "pressure", "lasalgaon",
                                   "_gbt_pressure_h1.joblib")
            svc = ForecastService.__new__(ForecastService)
            with self.assertRaises(ModelNotAvailableError):
                svc._load_artifact(missing, 1, "demand-pressure")

    def test_wrong_market_artifact_label_still_rejected(self):
        # A Lasalgaon-trained artifact must NOT serve a Pune(Pimpri) request
        # even if a path resolved: _check_series remains the second gate.
        svc = ForecastService.__new__(ForecastService)

        class FakeArtifact:
            series_label = ("Onion | Maharashtra | Nashik | Lasalgaon | "
                            "All | All")

        with self.assertRaises(SeriesMismatchError):
            svc._check_series(FakeArtifact(), _ident(market="Pune(Pimpri)"))

    def test_lasalgaon_district_mismatch_rejected(self):
        # Lasalgaon is in Nashik; a Pune-district Lasalgaon request must not
        # match the Nashik/Lasalgaon series identity.
        svc = ForecastService.__new__(ForecastService)

        class FakeArtifact:
            series_label = ("Onion | Maharashtra | Nashik | Lasalgaon | "
                            "All | All")

        with self.assertRaises(SeriesMismatchError):
            svc._check_series(FakeArtifact(),
                              _ident(market="Lasalgaon", district="Pune"))
        # ...while the correct Nashik district still matches.
        svc._check_series(FakeArtifact(),
                          _ident(market="Lasalgaon", district="Nashik"))


if __name__ == "__main__":
    unittest.main()
