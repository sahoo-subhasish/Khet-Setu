from __future__ import annotations

import sys
import unittest
from unittest.mock import patch

from data_collector.cli import main


class TestCollectionCLI(unittest.TestCase):
    def test_help_works(self):
        with patch.object(
            sys,
            "argv",
            ["cli.py", "--help"],
        ):
            with self.assertRaises(SystemExit) as ctx:
                main()

        self.assertEqual(
            ctx.exception.code,
            0,
        )


if __name__ == "__main__":
    unittest.main()