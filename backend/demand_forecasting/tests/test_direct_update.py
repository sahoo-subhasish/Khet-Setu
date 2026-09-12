"""Tests for the production AGMARKNET-direct incremental updater."""

from __future__ import annotations

import unittest
from datetime import date
from unittest import mock

from data_collector.agmarknet_scope import (
    PUNE_PIMPRI_ONION,
)
from data_collector.direct_update import (
    _month_years_back,
    months_to_refresh,
    _parse_force_month,
    run_update,
)



class TestMonthHelpers(unittest.TestCase):
    def test_month_years_back(self):
        self.assertEqual(
            _month_years_back(2026, 1, 1),
            (2025, 12),
        )

        self.assertEqual(
            _month_years_back(2026, 9, 2),
            (2026, 7),
        )

    def test_months_to_refresh(self):
        self.assertEqual(
            months_to_refresh(
                date(2026, 9, 10),
                months_back=1,
            ),
            [
                (2026, 8),
                (2026, 9),
            ],
        )

        self.assertEqual(
            months_to_refresh(
                date(2026, 1, 10),
                months_back=2,
            ),
            [
                (2025, 11),
                (2025, 12),
                (2026, 1),
            ],
        )


class TestForceMonth(unittest.TestCase):
    def test_valid_force_month(self):
        self.assertEqual(
            _parse_force_month("2026-09"),
            (2026, 9),
        )

    def test_invalid_month(self):
        with self.assertRaises(Exception):
            _parse_force_month("2026-13")


class TestRunUpdate(unittest.TestCase):
    def test_run_update_uses_requested_months(self):
        fake_storage = mock.Mock()
        fake_storage.save_records.return_value = 1

        with mock.patch(
            "data_collector.direct_update.StorageEngine",
            return_value=fake_storage,
        ), mock.patch(
            "data_collector.direct_update.update_month",
            side_effect=[
                {
                    "year": 2026,
                    "month": 8,
                    "n_raw_fetched": 1,
                    "n_market": 1,
                    "n_canonical": 1,
                    "n_saved": 1,
                },
                {
                    "year": 2026,
                    "month": 9,
                    "n_raw_fetched": 1,
                    "n_market": 1,
                    "n_canonical": 1,
                    "n_saved": 1,
                },
            ],
        ) as mock_update:

            report = __import__(
                "data_collector.direct_update",
                fromlist=["run_update"],
            ).run_update(
                scope=PUNE_PIMPRI_ONION,
                months_back=1,
            )

        self.assertEqual(
            report["n_saved_total"],
            2,
        )

        self.assertEqual(
            mock_update.call_count,
            2,
        )

        first = mock_update.call_args_list[0]

        self.assertEqual(
            first.args[:2],
            (2026, 8),
        )

        self.assertEqual(
            first.kwargs["scope"],
            PUNE_PIMPRI_ONION,
        )

    def test_force_month_only_refreshes_one_month(self):
        with mock.patch(
            "data_collector.direct_update.StorageEngine"
        ), mock.patch(
            "data_collector.direct_update.update_month",
            return_value={
                "year": 2025,
                "month": 12,
                "n_raw_fetched": 1,
                "n_market": 1,
                "n_canonical": 1,
                "n_saved": 1,
            },
        ) as mock_update:

            report = run_update(
                scope=PUNE_PIMPRI_ONION,
                force_month=(2025, 12),
            )

        self.assertEqual(
            report["months"],
            [
                {
                    "year": 2025,
                    "month": 12,
                }
            ],
        )

        mock_update.assert_called_once()


if __name__ == "__main__":
    unittest.main()