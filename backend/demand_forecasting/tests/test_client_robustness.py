"""
Failure-mode tests for the data-source clients (mocked HTTP, no live calls).

Covers: retries, 429 Retry-After handling, malformed/empty responses,
pagination guards, missing API key errors, and secret redaction in logs.
"""

import unittest
from unittest.mock import patch, MagicMock

import requests

from backend.demand_forecasting.data_collector.config import Config



def fast_config(**overrides):
    base = dict(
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




if __name__ == "__main__":
    unittest.main()
