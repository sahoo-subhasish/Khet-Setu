from __future__ import annotations

import unittest
from pathlib import Path

from data_collector.config import (
    Config,
    default_config,
)


class TestConfig(unittest.TestCase):
    def test_default_config_has_agmarknet_url(self):
        self.assertTrue(
            isinstance(
                default_config.AGMARKNET_OFFICIAL_URL,
                str,
            )
        )

        self.assertTrue(
            default_config.AGMARKNET_OFFICIAL_URL.startswith(
                "https://"
            )
        )

    def test_default_paths_are_paths(self):
        self.assertIsInstance(
            default_config.DUCKDB_PATH,
            Path,
        )

        self.assertIsInstance(
            default_config.PARQUET_DIR,
            Path,
        )

    def test_config_constructs(self):
        config = Config()

        self.assertIsNotNone(
            config
        )


if __name__ == "__main__":
    unittest.main()