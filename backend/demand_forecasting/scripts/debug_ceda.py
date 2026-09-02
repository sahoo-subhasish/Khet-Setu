"""Debug CEDA client: inspect raw API responses and DB coverage per source."""
import sys
import io
import json
import logging

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
logging.basicConfig(level=logging.WARNING)

out = []
def log(msg):
    out.append(str(msg))

from backend.demand_forecasting.data_collector.config import default_config
from backend.demand_forecasting.data_collector.client_ceda import CedaAgmarknetClient
import duckdb

# 1. Check DB coverage per source
log("=== DB coverage per source ===")
con = duckdb.connect(str(default_config.DUCKDB_PATH))
rows = con.execute("""
    SELECT source, MIN(arrival_date), MAX(arrival_date), COUNT(*)
    FROM daily_mandi_prices GROUP BY source
""").fetchall()
for r in rows:
    log(f"  source={r[0]} min={r[1]} max={r[2]} count={r[3]}")
con.close()

# 2. Raw CEDA API probe
log("")
log("=== Raw CEDA API probe (Onion=23, Maharashtra=27, Aug 2026) ===")
ceda = CedaAgmarknetClient()
payload = {
    "state_id": 27,
    "commodity_id": 23,
    "district_id": None,
    "start_date": "2026-08-10",
    "end_date": "2026-08-17",
    "calculation_type": "d",
    "data_type": "modal",
    "chart_type": "datadownload",
}
import requests
try:
    r = ceda.session.post(f"{default_config.CEDA_BASE_URL}/prices", json=payload, timeout=45)
    log(f"HTTP status: {r.status_code}")
    log(f"Response headers: {dict(r.headers)}")
    body = r.text[:800]
    log(f"Response body (first 800 chars): {body}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

# 3. Try an older date range (2025) to see if archive works at all
log("")
log("=== Raw CEDA API probe (older: 2025-01-01 to 2025-01-07) ===")
payload2 = dict(payload)
payload2["start_date"] = "2025-01-01"
payload2["end_date"] = "2025-01-07"
try:
    r2 = ceda.session.post(f"{default_config.CEDA_BASE_URL}/prices", json=payload2, timeout=45)
    log(f"HTTP status: {r2.status_code}")
    log(f"Response body (first 800 chars): {r2.text[:800]}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

with open("backend/demand_forecasting/scripts/debug_ceda_output.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(out))
print("DONE")