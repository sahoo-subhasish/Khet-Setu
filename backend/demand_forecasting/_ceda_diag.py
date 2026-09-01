"""Temporary diagnostic + one-year verification for the authenticated CEDA client.

This is a MANUAL verification script (not part of the test suite). It exercises
the official authenticated API for a single small query and writes a JSON
summary next to this file. It does NOT perform a multi-year backfill.

Usage (from this directory, backend/demand_forecasting):
    Windows PowerShell :  $env:CEDA_API_KEY='your_key' ; python _ceda_diag.py
    Linux / macOS      :  export CEDA_API_KEY=your_key ; python _ceda_diag.py

The credential is read ONLY from the CEDA_API_KEY environment variable; it is
never hardcoded and never printed.

Verified one-year baseline (2024-08-29 probe):
    Onion / Maharashtra / Pune / Pune(Pimpri) / 2024-01-01 -> 2024-12-31
        prices    ~= 288
        quantities ~= 237
"""

import json
import os
import sys
from pathlib import Path

from data_collector.client_ceda import CedaAgmarknetClient, CedaApiKeyError
from data_collector.config import default_config
from data_collector.models import CollectionFilter

COMMODITY = "Onion"
STATE = "Maharashtra"
DISTRICT = "Pune"
MARKET = "Pune(Pimpri)"
START = "2024-01-01"
END = "2024-12-31"


def main() -> int:
    key = os.environ.get("CEDA_API_KEY", "")
    if not key.strip():
        print("CEDA_API_KEY is not set. Set it in your terminal before running:")
        print("  Linux/macOS : export CEDA_API_KEY=your_key")
        print("  Windows     : $env:CEDA_API_KEY='your_key'")
        print("Obtain a key via CEDA API registration "
              "(api.ceda.ashoka.edu.in/documentation/).")
        return 127

    client = CedaAgmarknetClient(default_config, api_key=key)
    # Resolve IDs first so ID-resolution failures surface clearly.
    commodity_id = client.find_commodity_id(COMMODITY)
    state_id = client.find_state_id(STATE)
    district_id = (client.find_district_id(state_id, DISTRICT)
                   if state_id is not None else None)
    market_id = client.find_market_id(MARKET, commodity_id, state_id, district_id)

    filt = CollectionFilter(
        commodity=COMMODITY, state=STATE, district=DISTRICT, market=MARKET,
        start_date=START, end_date=END,
    )
    try:
        records, anomalies = client.fetch_records(filt)
    except CedaApiKeyError as ex:
        result = {"status": "auth-error", "message": str(ex)}
        Path("ceda_api_diag_result.json").write_text(json.dumps(result, indent=2))
        print(json.dumps(result, indent=2))
        return 1

    price_count = sum(1 for r in records if r.modal_price is not None)
    qty_count = sum(1 for r in records if r.arrival_quantity is not None)
    result = {
        "status": "ok",
        "base_url": client._base(),
        "query": {
            "commodity": COMMODITY, "state": STATE, "district": DISTRICT,
            "market": MARKET, "start_date": START, "end_date": END,
        },
        "resolved_ids": {
            "commodity_id": commodity_id, "state_id": state_id,
            "district_id": district_id, "market_id": market_id,
        },
        "price_records": price_count,
        "quantity_records": qty_count,
        "total_records": len(records),
        "anomalies": anomalies,
        "expected_baseline": {"price_records": "~288", "quantity_records": "~237"},
    }
    Path("ceda_api_diag_result.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
