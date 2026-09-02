"""Deterministic unit tests for the authenticated CEDA client.

All HTTP is mocked with fake placeholder credentials (api_key="test-key").
No live API calls and no multi-year collection.
"""

import unittest
from unittest.mock import patch, MagicMock

import requests

from backend.demand_forecasting.data_collector.client_ceda import (
    CedaAgmarknetClient, CedaApiKeyError,
)
from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.models import CollectionFilter


def fast_config(**overrides):
    base = dict(
        MAX_RETRIES=2,
        INITIAL_RETRY_DELAY=0.0,
        MAX_RETRY_DELAY=60.0,
        REQUEST_PACING_DELAY=0.0,
    )
    base.update(overrides)
    return Config(**base)


def resp(payload=None, status_code=200, headers=None):
    r = MagicMock(status_code=status_code)
    r.headers = headers or {}
    r.json.side_effect = lambda: payload
    r.text = "payload"
    return r


COMMODITY_ID, STATE_ID, DISTRICT_ID, MARKET_ID = 23, 27, 521, 2494
PRICE_ROW = {
    "date": "2024-06-01T00:00:00.000Z",
    "commodity_id": COMMODITY_ID,
    "census_state_id": STATE_ID,
    "census_district_id": DISTRICT_ID,
    "market_id": MARKET_ID,
    "min_price": 1400, "modal_price": 1500, "max_price": 1600,
}
QTY_ROW = {
    "date": "2024-06-01T00:00:00.000Z",
    "commodity_id": COMMODITY_ID,
    "census_state_id": STATE_ID,
    "census_district_id": DISTRICT_ID,
    "market_id": MARKET_ID,
    "quantity": 1.5,
}


class TestCedaAuthenticated(unittest.TestCase):
    def setUp(self):
        self.client = CedaAgmarknetClient(fast_config(), api_key="test-key")
        self.client.find_commodity_id = lambda _n: COMMODITY_ID
        self.client.find_state_id = lambda _n: STATE_ID
        self.client.find_district_id = lambda _s, _d: DISTRICT_ID
        self.client.find_market_id = lambda *_a: MARKET_ID
        self.client._catalog_loaded = True
        self.client._markets_loaded = {(COMMODITY_ID, STATE_ID, DISTRICT_ID)}
        self.client._commodity_names = {COMMODITY_ID: "Onion"}
        self.client._state_names = {STATE_ID: "Maharashtra"}
        self.client._district_names = {DISTRICT_ID: "Pune"}
        self.client._market_names = {MARKET_ID: "Pune(Pimpri)"}

    def _fetch(self, prices, quantities):
        calls = {}

        def side_effect(endpoint, payload):
            calls[endpoint] = payload
            if endpoint == "prices":
                return [dict(r) for r in prices]
            if endpoint == "quantities":
                return [dict(r) for r in quantities]
            return []

        filt = CollectionFilter(
            commodity="Onion", state="Maharashtra", district="Pune",
            market="Pune(Pimpri)",
            start_date="2024-01-01", end_date="2024-12-31",
        )
        with patch.object(self.client, "_post_with_retry", side_effect=side_effect):
            records, anomalies = self.client.fetch_records(filt)
        return records, anomalies, calls

    def test_successful_authenticated_request(self):
        records, _anom, calls = self._fetch([PRICE_ROW], [QTY_ROW])
        self.assertEqual(len(records), 1)
        rec = records[0]
        self.assertEqual(rec.commodity, "Onion")
        self.assertEqual(rec.state, "Maharashtra")
        self.assertEqual(rec.district, "Pune")
        self.assertIn("Pimpri", rec.market)
        self.assertEqual(rec.min_price, 1400.0)
        self.assertEqual(rec.modal_price, 1500.0)
        self.assertEqual(rec.max_price, 1600.0)
        self.assertEqual(rec.arrival_quantity, 1.5)
        self.assertEqual(rec.quantity_unit, "Tonnes")
        self.assertEqual(rec.source, "Agmarknet-CEDA")
        p = calls.get("prices")
        self.assertEqual(p["commodity_id"], COMMODITY_ID)
        self.assertEqual(p["state_id"], STATE_ID)
        self.assertEqual(p["district_id"], [DISTRICT_ID])
        self.assertEqual(p["market_id"], [MARKET_ID])
        self.assertEqual(p["from_date"], "2024-01-01")
        self.assertEqual(p["to_date"], "2024-12-31")

    def test_price_normalization(self):
        records, _anom, _ = self._fetch([PRICE_ROW], [])
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0].modal_price, 1500.0)

    def test_quantity_or_orphan_normalization(self):
        records, _anom, _ = self._fetch([], [QTY_ROW])
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0].arrival_quantity, 1.5)
        self.assertEqual(records[0].quantity_unit, "Tonnes")
        self.assertTrue(records[0].modal_price is None)

    def test_one_year_is_single_chunk(self):
        chunks = self.client._generate_date_chunks("2024-01-01", "2024-12-31")
        self.assertEqual(len(chunks), 1)
        self.assertEqual(chunks[0], ("2024-01-01", "2024-12-31"))

    def test_multi_year_chunks_are_bounded(self):
        import datetime as _dt
        chunks = self.client._generate_date_chunks("2023-01-01", "2024-12-31")
        self.assertEqual(len(chunks), 2)
        for s, e in chunks:
            days = (_dt.datetime.strptime(e, "%Y-%m-%d")
                    - _dt.datetime.strptime(s, "%Y-%m-%d")).days + 1
            self.assertLessEqual(days, 366)


class TestCedaCatalog(unittest.TestCase):
    def _client(self):
        return CedaAgmarknetClient(fast_config(), api_key="test-key")

    def test_catalog_resolution_state_district_commodity(self):
        client = self._client()
        geo_flat = [
            {"census_state_id": 27, "census_state_name": "Maharashtra",
             "census_district_id": 521, "census_district_name": "Pune"},
            {"census_state_id": 27, "census_state_name": "Maharashtra",
             "census_district_id": 527, "census_district_name": "Satara"},
        ]
        comms = [{"commodity_id": 23, "commodity_name": "Onion"}]
        r_geo = resp({"output": {"data": geo_flat}}, 200)
        r_comm = resp({"output": {"data": comms}}, 200)
        with patch.object(client.session, "get", side_effect=[r_geo, r_comm]) as mget:
            self.assertEqual(client.find_state_id("Maharashtra"), 27)
            self.assertEqual(client.find_district_id(27, "Pune"), 521)
            self.assertEqual(client.find_district_id(27, "Satara"), 527)
            self.assertEqual(client.find_commodity_id("Onion"), 23)
        self.assertLessEqual(mget.call_count, 2)

    def test_market_resolution_via_post(self):
        # Mirrors the LIVE CEDA /agmarknet/markets response for Pune district:
        # market_id 2494 is stored as "Pune(Pimpri)" (no " Apmc" suffix).
        from backend.demand_forecasting.data_collector.client_ceda import _normalize_market_name
        self.assertEqual(_normalize_market_name("Pune(Pimpri) Apmc"),
                         _normalize_market_name("Pune(Pimpri)"))
        client = self._client()
        market_rows = [
            {"market_id": 2494, "market_name": "Pune(Pimpri)"},
            {"market_id": 2495, "market_name": "Pune(Khadiki)"},
        ]
        with patch.object(client, "_post_with_retry", return_value=market_rows):
            self.assertEqual(client.find_market_id("Pune(Pimpri)", 23, 27, 521), 2494)
            self.assertEqual(client.find_market_id("Pune(Pimpri) Apmc", 23, 27, 521), 2494)
            self.assertEqual(client.find_market_id("Pune(Pimpri) APMC", 23, 27, 521), 2494)
            self.assertIsNone(client.find_market_id("Unknown Market", 23, 27, 521))


class TestCedaHttpFailures(unittest.TestCase):
    def setUp(self):
        self.client = CedaAgmarknetClient(fast_config(), api_key="test-key")

    def test_missing_api_key_raises_informative_error(self):
        with patch.dict("os.environ", {"CEDA_API_KEY": ""}):
            client = CedaAgmarknetClient(fast_config())
            with self.assertRaises(CedaApiKeyError) as ctx:
                client._post_with_retry("prices", {})
            self.assertIn("CEDA_API_KEY", str(ctx.exception))

    @patch("backend.demand_forecasting.data_collector.client_ceda.time.sleep")
    @patch.object(requests.Session, "post")
    def test_429_with_rate_limit_reset(self, mock_post, mock_sleep):
        mock_post.side_effect = [
            resp({}, 429, headers={"RateLimit-Reset": "5"}),
            resp({"output": {"data": [PRICE_ROW]}}, 200),
        ]
        rows = self.client._post_with_retry("prices", {})
        self.assertEqual(len(rows), 1)
        mock_sleep.assert_any_call(5.0)

    @patch("backend.demand_forecasting.data_collector.client_ceda.time.sleep")
    @patch.object(requests.Session, "post")
    def test_429_wait_low_budget_pre_request(self, mock_post, mock_sleep):
        self.client._rl_remaining = 1
        self.client._rl_reset = 7
        mock_post.side_effect = [resp({"output": {"data": []}}, 200)]
        self.client._post_with_retry("prices", {})
        mock_sleep.assert_any_call(7.0)

    @patch("backend.demand_forecasting.data_collector.client_ceda.time.sleep")
    @patch.object(requests.Session, "post")
    def test_500_retries_then_empty(self, mock_post, mock_sleep):
        mock_post.side_effect = [resp({}, 500) for _ in range(3)]
        self.assertEqual(self.client._post_with_retry("prices", {}), [])
        self.assertEqual(mock_post.call_count, 2)

    @patch("backend.demand_forecasting.data_collector.client_ceda.time.sleep")
    @patch.object(requests.Session, "post")
    def test_502_then_success(self, mock_post, mock_sleep):
        mock_post.side_effect = [
            resp({}, 502),
            resp({"output": {"data": [PRICE_ROW]}}, 200),
        ]
        rows = self.client._post_with_retry("prices", {})
        self.assertEqual(len(rows), 1)

    @patch("backend.demand_forecasting.data_collector.client_ceda.time.sleep")
    @patch.object(requests.Session, "post")
    def test_timeout_then_success(self, mock_post, mock_sleep):
        mock_post.side_effect = [
            requests.Timeout("timeout"),
            resp({"output": {"data": [PRICE_ROW]}}, 200),
        ]
        rows = self.client._post_with_retry("prices", {})
        self.assertEqual(len(rows), 1)


if __name__ == "__main__":
    unittest.main()