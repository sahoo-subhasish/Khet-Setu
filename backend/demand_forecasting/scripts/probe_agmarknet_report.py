"""Empirically discover the official AGMARKNET daily-price-arrival report API shape."""
import json

import requests

BASE = "https://api.agmarknet.gov.in/v1"
H = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0",
    "Accept": "application/json",
}


def post_report(label, form):
    r = requests.post(f"{BASE}/daily-price-arrival/report", data=form, headers=H, timeout=60)
    print(f"\n=== POST {label} -> HTTP {r.status_code} ===")
    ct = r.headers.get("Content-Type", "")
    if "json" in ct:
        body = r.json()
        text = json.dumps(body, default=str)
        print(text[:1800])
        return body
    print("Content-Type:", ct, "body:", r.text[:400])
    return None


# 1. Minimal empty POST -- read validation error
post_report("empty", {})

# 2. Try the classic AGMARKNET param naming with Onion id=23 (per filters cmdt_data? need id)
# Fetch Onion id from filters
f = requests.get(f"{BASE}/daily-price-arrival/filters", headers=H, timeout=60).json()["data"]
onion = next((c for c in f["cmdt_data"] if c["cmdt_name"].lower() == "onion"), None)
mh = next((s for s in f["state_data"] if s["state_name"] == "Maharashtra"), None)
print("\nOnion:", onion, "Maharashtra:", mh)
print("type_data:", f["type_data"])
