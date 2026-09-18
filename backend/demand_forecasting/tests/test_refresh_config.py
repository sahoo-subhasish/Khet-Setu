from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from data_collector.refresh_config import (
    load_refresh_targets,
)


class TestRefreshConfig(unittest.TestCase):
    def _write(self, payload):
        tmp = tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            suffix=".json",
            delete=False,
        )
        try:
            json.dump(payload, tmp)
            return Path(tmp.name)
        finally:
            tmp.close()

    def test_loads_enabled_targets(self):
        path = self._write(
            {
                "targets": [
                    {
                        "name": "enabled",
                        "commodity": "Onion",
                        "state": "Odisha",
                        "district": "Bargarh",
                        "market": "Bargarh",
                        "enabled": True,
                    },
                    {
                        "name": "disabled",
                        "commodity": "Potato",
                        "state": "Odisha",
                        "district": "Dhenkanal",
                        "market": "Hindol APMC",
                        "enabled": False,
                    },
                ]
            }
        )

        try:
            targets = load_refresh_targets(path)
        finally:
            path.unlink(missing_ok=True)

        self.assertEqual(len(targets), 1)
        self.assertEqual(targets[0].name, "enabled")

    def test_rejects_duplicate_names(self):
        path = self._write(
            {
                "targets": [
                    {
                        "name": "duplicate",
                        "commodity": "Onion",
                        "state": "Odisha",
                        "district": "Bargarh",
                        "market": "Bargarh",
                    },
                    {
                        "name": "duplicate",
                        "commodity": "Potato",
                        "state": "Odisha",
                        "district": "Bargarh",
                        "market": "Bargarh",
                    },
                ]
            }
        )

        try:
            with self.assertRaises(ValueError):
                load_refresh_targets(path)
        finally:
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    unittest.main()
