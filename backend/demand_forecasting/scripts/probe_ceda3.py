"""
Paced CEDA boundary probe: confirms (a) the exact end-of-data date,
(b) the earliest available data, (c) whether /prices honors data_type.
Sleeps between requests to respect the CEDA rate limit (429s observed
when firing rapid consecutive requests).
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import requests

BASE = "https://agmarknet.ceda.ashoka.edu.in/api"
HEADERS = {"Accept": "application/json", "Content-Type": "application/json"}
TIMEOUT = 45
PACING = 25.0  # seconds between requests (429 observed without pacing)

payload = {
    "state_id": 27,        # Maharashtra
    "commodity_id": 23,    # Onion
    "district_id": None,
    "calculation_type": "d",
    "data_type": "modal",
    "chart_type": "datadownload",
}


def post(endpoint, extra):
    url = f"{BASE}/{endpoint}"
    for attempt in range(3):
        r = requests.post(url, headers=HEADERS, json={**payload, **extra}, timeout=TIMEOUT)
        if r.status_code == 429:
            print(f"  429 on {endpoint} {extra.get('start_date')}; sleeping 60s...")
            time.sleep(60)
            continue
        break
    body = r.json() if "json" in r.headers.get("Content-Type", "") else r.text[:200]
    rows = body.get("data", []) if isinstance(body, dict) else []
    return r.status_code, rows


windows = [
    ("prices", "2025-11-01", "2025-11-30"),
    ("prices", "2025-12-01", "2025-12-31"),
    ("prices", "2026-01-01", "2026-06-30"),
    ("prices", "2026-07-01", "2026-08-29"),
    ("prices", "2022-06-01", "2022-12-31"),
    ("prices", "2021-01-01", "2021-12-31"),
    ("prices", "2020-01-01", "2020-12-31"),
]

first = True
for endpoint, start, end in windows:
    if not first:
        time.sleep(PACING)
    first = False
    status, rows = post(endpoint, {"start_date": start, "end_date": end})
    dates = sorted({r.get("t") for r in rows if isinstance(r, dict)}) if rows else []
    print(f"POST /{endpoint} {start}..{end} -> HTTP {status}, rows={len(rows)}"
          + (f", dates {dates[0]}..{dates[-1]} ({len(dates)} distinct)" if dates else ""))
    if rows and endpoint == "prices" and start < "2022":
        print("   sample:", json.dumps(rows[0], default=str))

# data_type variants on a known-good window (Oct 2025)
for dt in ("min", "max"):
    time.sleep(PACING)
    status, rows = post("prices", {"start_date": "2025-10-01", "end_date": "2025-10-03", "data_type": dt})
    print(f"POST /prices data_type={dt} 2025-10-01..03 -> HTTP {status}, rows={len(rows)}")
    if rows:
        print("   sample:", json.dumps(rows[0], default=str))
