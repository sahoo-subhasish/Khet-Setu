from __future__ import annotations

import unittest
from unittest.mock import Mock

import requests

from data_collector.agmarknet_catalog_client import (
    AgmarknetCatalogClient,
    AgmarknetCatalogError,
)


class FakeResponse:
    def __init__(
        self,
        payload,
        status_code=200,
        text="",
    ):
        self._payload = payload
        self.status_code = status_code
        self.text = text

    @property
    def ok(self):
        return 200 <= self.status_code < 300

    def json(self):
        return self._payload


class TestAgmarknetCatalogClient(unittest.TestCase):
    def test_get_filters(self):
        session = Mock()
        session.get.return_value = FakeResponse(
            {
                "status": True,
                "data": {
                    "cmdt_data": []
                },
            }
        )

        client = AgmarknetCatalogClient(
            session=session
        )

        payload = client.get_filters()

        self.assertIn(
            "data",
            payload,
        )

    def test_list_states(self):
        session = Mock()
        session.get.return_value = FakeResponse(
            {
                "status": "success",
                "states": [],
                "pagination": {
                    "total_pages": 1
                },
            }
        )

        client = AgmarknetCatalogClient(
            session=session
        )

        payload = client.list_states(
            page=1
        )

        self.assertIn(
            "states",
            payload,
        )

        session.get.assert_called_once()

    def test_market_list(self):
        session = Mock()
        session.get.return_value = FakeResponse(
            {
                "data": [
                    {
                        "market_id": 2148,
                        "market_name": "Pune(Pimpri)",
                        "state_id": 20,
                        "state_name": "Maharashtra",
                    }
                ]
            }
        )

        client = AgmarknetCatalogClient(
            session=session
        )

        rows = client.list_markets_for_commodity(
            23
        )

        self.assertEqual(
            rows[0]["market_id"],
            2148,
        )

    def test_timeout_wrapped(self):
        session = Mock()
        session.get.side_effect = requests.Timeout(
            "timeout"
        )

        client = AgmarknetCatalogClient(
            session=session
        )

        with self.assertRaises(
            AgmarknetCatalogError
        ):
            client.get_filters()