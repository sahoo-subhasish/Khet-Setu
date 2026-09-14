from __future__ import annotations

import unittest
from unittest.mock import Mock

from data_collector.agmarknet_catalog import (
    AgmarknetCatalog,
)


class TestAgmarknetCatalog(unittest.TestCase):
    def setUp(self):
        self.client = Mock()

        self.client.get_filters.return_value = {
            "status": True,
            "message": "Filters fetched successfully",
            "data": {
                "cmdt_data": [
                    {
                        "cmdt_id": 23,
                        "cmdt_name": "Onion",
                        "cmdt_group_id": 6,
                    },
                    {
                        "cmdt_id": 15,
                        "cmdt_name": "Cotton",
                        "cmdt_group_id": 4,
                    },
                ]
            },
        }

        self.client.list_all_states.return_value = [
            {
                "id": 20,
                "state_name": "Maharashtra",
                "districts": [
                    {
                        "id": 364,
                        "district_name": "Pune",
                    },
                ],
            },
            {
                "id": 21,
                "state_name": "Other State",
                "districts": [
                    {
                        "id": 999,
                        "district_name": "Other District",
                    },
                ],
            },
        ]

        self.client.list_markets_for_commodity.return_value = [
            {
                "market_id": 2148,
                "market_name": "Pune(Pimpri)",
                "state_id": 20,
                "state_name": "Maharashtra",
            },
            {
                "market_id": 3000,
                "market_name": "Mumbai",
                "state_id": 20,
                "state_name": "Maharashtra",
            },
        ]

        self.catalog = AgmarknetCatalog(
            client=self.client
        )

    def test_resolves_known_series(self):
        entry = self.catalog.resolve(
            "Onion",
            "Maharashtra",
            "Pune",
            "Pune(Pimpri)",
        )

        self.assertEqual(
            entry.commodity_id,
            23,
        )
        self.assertEqual(
            entry.state_id,
            20,
        )
        self.assertEqual(
            entry.district_id,
            364,
        )
        self.assertEqual(
            entry.market_id,
            2148,
        )

    def test_market_normalization(self):
        entry = self.catalog.resolve(
            "Onion",
            "Maharashtra",
            "Pune",
            "Pune Pimpri",
        )

        self.assertEqual(
            entry.market,
            "Pune(Pimpri)",
        )

    def test_unknown_commodity_rejected(self):
        with self.assertRaises(ValueError):
            self.catalog.resolve(
                "Wheat",
                "Maharashtra",
                "Pune",
                "Pune(Pimpri)",
            )

    def test_unknown_district_rejected(self):
        with self.assertRaises(ValueError):
            self.catalog.resolve(
                "Onion",
                "Maharashtra",
                "Nashik",
                "Pune(Pimpri)",
            )

    def test_unknown_market_rejected(self):
        with self.assertRaises(ValueError):
            self.catalog.resolve(
                "Onion",
                "Maharashtra",
                "Pune",
                "Nagpur",
            )

    def test_market_from_different_state_is_not_used(self):
        self.client.list_markets_for_commodity.return_value = [
            {
                "market_id": 4000,
                "market_name": "Pune(Pimpri)",
                "state_id": 999,
                "state_name": "Other State",
            }
        ]

        with self.assertRaises(ValueError):
            self.catalog.resolve(
                "Onion",
                "Maharashtra",
                "Pune",
                "Pune(Pimpri)",
            )


if __name__ == "__main__":
    unittest.main()