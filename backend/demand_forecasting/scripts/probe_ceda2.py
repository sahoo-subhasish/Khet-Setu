"""
Follow-up CEDA probe: /quantities field names, the exact end-of-data boundary,
and the earliest available date.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import requests

BASE = "https://agmarknet.ceda.ashoka.edu.in/api"
HEADERS = {"Accept": "application/json", "Content-Type": "application/json"}
TIMEOUT = 45

# Maharashtra (27) / Onion (23) from the first probe
payload = {
    "state_id": 27,
    "commodity_id": 23,
    "district_id": None,
    "calculation_type": "d",
    "data_type": "modal",
    "chart_type": "datadownload",
}


def probe(name, endpoint, extra, limit=3):
    r = requests.post(
        f"{BASE}/{endpoint}", headers=HEADERS, json={**payload, **extra}, timeout=TIMEOUT
    )
    body = r.json() if "json" in r.headers.get("Content-Type", "") else r.text[:300]
    rows = body.get("data", []) if isinstance(body, dict) else body
    print(f"\nPOST /{endpoint} {extra.get('start_date')}..{extra.get('end_date')} -> HTTP {r.status_code}, rows={len(rows) if isinstance(rows, list) else '?'}")
    if isinstance(rows, list) and rows:
        print("  first row:", json.dumps(rows[0], default=str))
        if endpoint == "prices":
            dates = sorted({row.get("t") for row in rows})
            print(f"  distinct dates: {len(dates)}  min={dates[0]}  max={dates[-1]}")
    return rows if isinstance(rows, list) else []


# 1. /quantities field names for a window that has data
q_rows = probe("quantities-oct2025", "quantities", {"start_date": "2025-10-01", "end_date": "2025-10-31"})
p_rows = probe("prices-oct2025", "prices", {"start_date": "2025-10-01", "end_date": "2025-10-31"})

# 2. Exact end-of-data boundary: walk November 2025 week by week
for start, end in [
    ("2025-11-01", "2025-11-07"),
    ("2025-11-08", "2025-11-15"),
    ("2025-11-16", "2025-11-30"),
    ("2025-12-01", "2025-12-31"),
    ("2026-01-01", "2026-01-31"),
    ("2026-07-01", "2026-08-29"),
]:
    rows = probe(f"boundary {start}..{end}", "prices", {"start_date": start, "end_date": end})

# 3. Earliest data: try pre-2023 windows
for start, end in [
    ("2022-01-01", "2022-01-15"),
    ("2021-01-01", "2021-01-15"),
    ("2020-01-01", "2020-01-15"),
]:
    rows = probe(f"earliest {start}..{end}", "prices", {"start_date": start, "end_date": end})

# 4. Does data_type matter? Try min/max variants on a known-good window
for dt in ["min", "max"]:
    r = requests.post(
        f"{BASE}/prices",
        headers=HEADERS,
        json={**payload, "start_date": "2025-10-01", "end_date": "2025-10-05", "data_type": dt},
        timeout=TIMEOUT,
    )
    body = r.json()
    rows = body.get("data", [])
    print(f"\nPOST /prices data_type={dt} -> HTTP {r.status_code}, rows={len(rows)}")
    if rows:
        print("  first row:", json.dumps(rows[0], default=str))
