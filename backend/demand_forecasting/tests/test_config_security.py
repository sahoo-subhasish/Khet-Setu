"""
Security & configuration hygiene tests.

The Data.gov.in API key that was hardcoded in config.py is COMPROMISED: these
tests make sure it never re-enters the codebase and that configuration/secrets
are handled through the environment only.
"""

import os
import unittest
from pathlib import Path

from backend.demand_forecasting.data_collector.config import Config, default_config

COMPROMISED_KEY = "579b464db66ec23bdd0000019406fe359ee7466977f5dd31ac86e797"
REPO_ROOT = Path(__file__).resolve().parents[3]
PACKAGE_ROOT = Path(__file__).resolve().parents[1]


class TestSecretHygiene(unittest.TestCase):

    def test_no_hardcoded_api_key_in_any_source_file(self):
        # Scan every Python file in the package EXCEPT this test, which must
        # define the sentinel constant to check against.
        this_test = Path(__file__).resolve()
        py_files = [
            p for p in PACKAGE_ROOT.rglob("*.py") if p.resolve() != this_test
        ]
        self.assertGreater(len(py_files), 0)
        for path in py_files:
            text = path.read_text(encoding="utf-8", errors="ignore")
            self.assertNotIn(
                COMPROMISED_KEY, text,
                f"{path.name} still contains the compromised API key",
            )

    def test_default_config_does_not_carry_a_secret(self):
        self.assertNotEqual(default_config.DATA_GOV_API_KEY, COMPROMISED_KEY)
        # With no env var set, the key defaults to empty (clients fail loudly).
        config = Config()
        expected = os.getenv("DATA_GOV_API_KEY", "")
        self.assertEqual(config.DATA_GOV_API_KEY, expected)

    def test_env_example_has_placeholders_only(self):
        env_example = REPO_ROOT / ".env.example"
        self.assertTrue(env_example.exists(), ".env.example is missing")
        text = env_example.read_text(encoding="utf-8")
        self.assertIn("DATA_GOV_API_KEY", text)
        self.assertNotIn(COMPROMISED_KEY, text)
        self.assertIn("your_data_gov_api_key_here", text)

    def test_requirements_manifest_lists_used_packages(self):
        req = PACKAGE_ROOT / "requirements.txt"
        self.assertTrue(req.exists(), "requirements.txt is missing")
        text = req.read_text(encoding="utf-8").lower()
        for pkg in ("duckdb", "pandas", "numpy", "pyarrow", "requests"):
            self.assertIn(pkg, text)

    def test_gitignore_covers_secrets_and_local_data(self):
        gitignore = PACKAGE_ROOT / ".gitignore"
        self.assertTrue(gitignore.exists(), ".gitignore is missing")
        text = gitignore.read_text(encoding="utf-8")
        for expected in (".env", "data/", "__pycache__/"):
            self.assertIn(expected, text)


if __name__ == "__main__":
    unittest.main()
