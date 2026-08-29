"""Probe raw data.gov.in response to verify field names (esp. arrivals). Uses client retry logic."""
import sys
import io
import json

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

out = []
def log(msg):
    out.append(str(msg))

from backend.demand_forecasting.data_collector.config import default_config
from backend.demand_forecasting.data_collector.client_datagov import DataGovClient

client = DataGovClient()
params = {
    "limit": 2,
    "filters[Commodity]": "Onion",
    "filters[State]": "Maharashtra",
    "filters[Arrival_Date]": "20/08/2026",
}
try:
    data = client._execute_request(default_config.DATA_GOV_RESOURCE_HISTORICAL, params)
    log(f"total={data.get('total')}")
    records = data.get("records", [])
    if records:
        log("RAW FIELD NAMES: " + json.dumps(list(records[0].keys())))
        log("RAW SAMPLE: " + json.dumps(records[0], indent=1)[:1500])
    else:
        log("no records returned")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

with open("backend/demand_forecasting/scripts/probe_fields_output.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(out))
print("DONE")
