"""
Failure-mode tests for the data-source clients (mocked HTTP, no live calls).

Covers: retries, 429 Retry-After handling, malformed/empty responses,
pagination guards, missing API key errors, and secret redaction in logs.
"""

import unittest
from unittest.mock import patch, MagicMock

import requests

from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.client_datagov import DataGovClient
from backend.demand_forecasting.data_collector.client_ceda import CedaAgmarknetClient

LOG_NAME_DATAGOV = "backend.demand_forecasting.data_collector.client_datagov"
LOG_NAME_CEDA = "backend.demand_forecasting.data_collector.client_ceda"


def fast_config(**overrides):
    base = dict(
        DATA_GOV_API_KEY="test-api-key",
        MAX_RETRIES=2,
        INITIAL_RETRY_DELAY=0.0,
        MAX_RETRY_DELAY=60.0,
        REQUEST_PACING_DELAY=0.0,
    )
    base.update(overrides)
    return Config(**base)


def _json_response(payload, status_code=200, headers=None):
    resp = MagicMock(status_code=status_code)
    resp.headers = headers or {}
    resp.json.side_effect = lambda: payload
    resp.text = "payload"
    return resp


class TestDataGovClientFailureModes(unittest.TestCase):

    def setUp(self):
        self.client = DataGovClient(fast_config())

    @patch.object(requests.Session, "get")
    def test_missing_api_key_raises_informative_error(self, mock_get):
        client = DataGovClient(Config(DATA_GOV_API_KEY=""))
        with self.assertRaises(RuntimeError) as ctx:
            client._execute_request("res", {})
        self.assertIn("DATA_GOV_API_KEY", str(ctx.exception))
        mock_get.assert_not_called()

    @patch(f"{LOG_NAME_DATAGOV}.time.sleep")
    @patch.object(requests.Session, "get")
    def test_429_honors_retry_after_header(self, mock_get, mock_sleep):
        mock_get.side_effect = [
            _json_response({}, status_code=429, headers={"Retry-After": "7"}),
            _json_response({"total": 0, "records": []}),
        ]
        data = self.client._execute_request("res", {})
        self.assertEqual(data, {"total": 0, "records": []})
        mock_sleep.assert_any_call(7.0)

    @patch(f"{LOG_NAME_DATAGOV}.time.sleep")
    @patch.object(requests.Session, "get")
    def test_429_without_header_uses_backoff(self, mock_get, mock_sleep):
        mock_get.side_effect = [
            _json_response({}, status_code=429),
            _json_response({"total": 0, "records": []}),
        ]
        data = self.client._execute_request("res", {})
        self.assertEqual(data["total"], 0)

    @patch(f"{LOG_NAME_DATAGOV}.time.sleep")
    @patch.object(requests.Session, "get")
    def test_exhausted_retries_raise_runtime_error(self, mock_get, mock_sleep):
        mock_get.side_effect = [
            _json_response({}, status_code=500) for _ in range(5)
        ]
        with self.assertRaises(RuntimeError):
            self.client._execute_request("res", {})
        self.assertEqual(mock_get.call_count, 2)  # MAX_RETRIES

    @patch(f"{LOG_NAME_DATAGOV}.time.sleep")
    @patch.object(requests.Session, "get")
    def test_malformed_json_retries(self, mock_get, mock_sleep):
        bad = MagicMock(status_code=200)
        bad.json.side_effect = ValueError("no json")
        bad.headers = {}
        good = _json_response({"total": 0, "records": []})
        mock_get.side_effect = [bad, good]
        data = self.client._execute_request("res", {})
        self.assertEqual(data["total"], 0)

    @patch.object(requests.Session, "get")
    def test_connection_errors_are_redacted_in_logs(self, mock_get):
        # requests exceptions embed the full URL including api-key -> the log
        # must never contain the raw key.
        err = requests.ConnectionError(
            "HTTPSConnectionPool(host='api.data.gov.in'): "
            "url /resource?api-key=test-api-key&format=json"
        )
        mock_get.side_effect = err
        with self.assertLogs(LOG_NAME_DATAGOV, level="WARNING") as captured:
            with self.assertRaises(RuntimeError):
                self.client._execute_request("res", {})
        joined = "\n".join(captured.output)
        self.assertNotIn("test-api-key", joined)
        self.assertIn("***", joined)

    def test_coerce_records_tolerates_malformed_shapes(self):
        self.assertEqual(DataGovClient._coerce_records({"records": [], "total": 0}), ([], 0))
        self.assertEqual(DataGovClient._coerce_records({"records": {"a": 1}, "total": 1}), ([{"a": 1}], 1))
        self.assertEqual(DataGovClient._coerce_records({"records": "bad", "total": "x"}), ([], 0))
        self.assertEqual(DataGovClient._coerce_records("not-a-dict"), ([], 0))

    @patch(f"{LOG_NAME_DATAGOV}.time.sleep")
    @patch.object(DataGovClient, "_execute_request")
    def test_pagination_continues_when_total_unknown(self, mock_exec, mock_sleep):
        """A zero/invalid total must not stop pagination early."""
        mock_exec.side_effect = [
            {"total": 0, "records": [{"commodity": "Onion", "arrival_date": "2026-08-27",
                                      "min_price": "1", "max_price": "2"}]},
            {"total": 0, "records": []},
        ]
        records, anomalies = self.client._fetch_single_query("res", {})
        self.assertEqual(len(records), 1)
        self.assertEqual(mock_exec.call_count, 2)

    @patch(f"{LOG_NAME_DATAGOV}.time.sleep")
    @patch.object(DataGovClient, "_execute_request")
    def test_empty_first_batch_stops_pagination(self, mock_exec, mock_sleep):
        mock_exec.return_value = {"total": 100, "records": []}
        records, _ = self.client._fetch_single_query("res", {})
        self.assertEqual(records, [])
        self.assertEqual(mock_exec.call_count, 1)


class TestCedaClientFailureModes(unittest.TestCase):

    def setUp(self):
        # Fake placeholder credential (never a real key).
        self.client = CedaAgmarknetClient(fast_config(), api_key="test-key")

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    def test_missing_api_key_raises_informative_error(self, mock_sleep):
        client = CedaAgmarknetClient(fast_config(), api_key="")
        with self.assertRaises(RuntimeError) as ctx:
            client._post_with_retry("prices", {})
        self.assertIn("CEDA_API_KEY", str(ctx.exception))

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_401_raises_clear_key_error(self, mock_post, mock_sleep):
        mock_post.side_effect = [_json_response({}, status_code=401)]
        with self.assertRaises(RuntimeError) as ctx:
            self.client._post_with_retry("prices", {})
        self.assertIn("CEDA_API_KEY", str(ctx.exception))

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_403_raises_clear_key_error(self, mock_post, mock_sleep):
        mock_post.side_effect = [_json_response({}, status_code=403)]
        with self.assertRaises(RuntimeError) as ctx:
            self.client._post_with_retry("prices", {})
        self.assertIn("credential", str(ctx.exception))

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_malformed_json_retries_then_returns_empty(self, mock_post, mock_sleep):
        bad = MagicMock(status_code=200)
        bad.json.side_effect = ValueError("no json")
        bad.headers = {}
        mock_post.side_effect = [bad, bad]
        result = self.client._post_with_retry("prices", {})
        self.assertEqual(result, [])
        self.assertEqual(mock_post.call_count, 2)

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_non_dict_json_returns_empty(self, mock_post, mock_sleep):
        mock_post.side_effect = [_json_response([1, 2, 3])]
        self.assertEqual(self.client._post_with_retry("prices", {}), [])

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_429_retries_then_succeeds(self, mock_post, mock_sleep):
        mock_post.side_effect = [
            _json_response({}, status_code=429, headers={"Retry-After": "3"}),
            _json_response({"data": [{"t": "2026-08-27"}]}),
        ]
        result = self.client._post_with_retry("prices", {})
        self.assertEqual(result, [{"t": "2026-08-27"}])
        mock_sleep.assert_any_call(3.0)

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_persistent_500_returns_empty_not_crash(self, mock_post, mock_sleep):
        mock_post.side_effect = [_json_response({}, status_code=500) for _ in range(5)]
        self.assertEqual(self.client._post_with_retry("prices", {}), [])
        self.assertEqual(mock_post.call_count, 2)

    @patch(f"{LOG_NAME_CEDA}.time.sleep")
    @patch.object(requests.Session, "post")
    def test_timeout_retries(self, mock_post, mock_sleep):
        mock_post.side_effect = [
            requests.Timeout("timed out"),
            _json_response({"data": []}),
        ]
        self.assertEqual(self.client._post_with_retry("prices", {}), [])


if __name__ == "__main__":
    unittest.main()
