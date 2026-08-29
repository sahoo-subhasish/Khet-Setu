"""
Live investigation of the CEDA Agmarknet API (public, no auth needed).

Verifies (with actual responses):
  - endpoint shapes for /states, /commodities, /prices, /quantities
  - exact field names returned by /prices and /quantities
  - historical date coverage (does CEDA data stop ~Oct 2025?)
  - recent-date coverage (does CEDA still publish current data?)

Run from the repository root:  python backend/demand_forecasting/scripts/probe_ceda.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import requests

BASE = "https://agmarknet.ceda.ashoka.edu.in/api"
HEADERS = {"Accept": "application/json", "Content-Type": "application/json"}
TIMEOUT = 45


def show(title, obj, limit=6):
    print(f"\n=== {title} ===")
    text = json.dumps(obj, indent=2, default=str)
    lines = text.splitlines()
    print("\n".join(lines[:limit]))
    if len(lines) > limit:
        print(f"... ({len(lines) - limit} more lines)")


# 1. Catalog endpoints
r = requests.get(f"{BASE}/states", headers=HEADERS, timeout=TIMEOUT)
print(f"GET /states -> HTTP {r.status_code}")
states = r.json()
show("GET /states body (first records)", states, 14)
mh = next(
    (s for s in states.get("data", []) if "maharashtra" in str(s).lower()), None
)
print(f"\nMaharashtra entry: {mh}")
state_id = mh.get("census_state_id") if mh else None

r = requests.get(f"{BASE}/commodities", headers=HEADERS, timeout=TIMEOUT)
print(f"\nGET /commodities -> HTTP {r.status_code}")
comms = r.json()
onion = next(
    (c for c in comms.get("data", []) if str(c).lower().find("onion") >= 0), None
)
print(f"Onion entry: {onion}")
commodity_id = onion.get("commodity_id") if onion else None

if state_id is None or commodity_id is None:
    print("Could not resolve ids; aborting price probes.")
    sys.exit(1)

payload = {
    "state_id": state_id,
    "commodity_id": commodity_id,
    "district_id": None,
    "calculation_type": "d",
    "data_type": "modal",
    "chart_type": "datadownload",
}

# 2. Probe a RECENT window (Aug 2026) -- does CEDA still publish current data?
recent = dict(payload, start_date="2026-08-01", end_date="2026-08-29")
r = requests.post(f"{BASE}/prices", headers=HEADERS, json=recent, timeout=TIMEOUT)
print(f"\nPOST /prices (2026-08-01..2026-08-29) -> HTTP {r.status_code}")
prices_recent = r.json()
show("POST /prices recent body", prices_recent, 25)

r = requests.post(f"{BASE}/quantities", headers=HEADERS, json=recent, timeout=TIMEOUT)
print(f"\nPOST /quantities (2026-08-01..2026-08-29) -> HTTP {r.status_code}")
qty_recent = r.json()
show("POST /quantities recent body", qty_recent, 25)

# 3. Probe around the suspected cutoff (Oct-Nov 2025)
cutoff = dict(payload, start_date="2025-10-01", end_date="2025-11-30")
r = requests.post(f"{BASE}/prices", headers=HEADERS, json=cutoff, timeout=TIMEOUT)
print(f"\nPOST /prices (2025-10-01..2025-11-30) -> HTTP {r.status_code}")
prices_oct = r.json()
if isinstance(prices_oct, dict):
    rows = prices_oct.get("data", [])
    dates = sorted({row.get("t") for row in rows if isinstance(row, dict)})
    print(f"rows: {len(rows)}; distinct dates: {len(dates)}; range: {dates[:1]}..{dates[-1:]}")
    if rows:
        show("sample price row (Oct-Nov 2025)", rows[0], 25)

# 4. Probe the deep historical end (Jan 2023)
hist = dict(payload, start_date="2023-01-01", end_date="2023-01-15")
r = requests.post(f"{BASE}/prices", headers=HEADERS, json=hist, timeout=TIMEOUT)
print(f"\nPOST /prices (2023-01-01..2023-01-15) -> HTTP {r.status_code}")
prices_hist = r.json()
if isinstance(prices_hist, dict):
    rows = prices_hist.get("data", [])
    print(f"rows: {len(rows)}")
    if rows:
        show("sample price row (Jan 2023)", rows[0], 25)
