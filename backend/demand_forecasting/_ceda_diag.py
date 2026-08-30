"""Temporary CEDA authenticated-API diagnostic. NOT production code.

Reads CEDA_API_KEY env var. Makes exactly:
  1x GET  /v1/agmarknet/commodities
  1x GET  /v1/agmarknet/geographies
  1x POST /v1/agmarknet/markets
  1x POST /v1/agmarknet/prices      (Onion/MH/Pune/Pune(Pimpri) Apmc, 2024 year)
  1x POST /v1/agmarknet/quantities  (same)
  1x GET  anonymous agmarknet.ceda.ashoka.edu.in/api/prices (comparison)
Results -> ceda_api_diag_result.json with the key redacted.
"""
import json
import os

import requests

BASE = "https://api.ceda.ashoka.edu.in/v1"
ANON = "https://agmarknet.ceda.ashoka.edu.in/api"
KEY = os.environ.get("CEDA_API_KEY", "")
if not KEY:
    raise SystemExit("CEDA_API_KEY not set")

H = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
RESULT = {}


def report(k, v):
    RESULT[k] = v
    print(f"== {k}: {json.dumps(v, default=str)[:600]}")


def timed(resp):
    return round(resp.elapsed.total_seconds(), 2)


def redact(o):
    return json.dumps(o, default=str).replace(KEY, "<REDACTED>")


# --- 1. commodities -----------------------------------------------------
r = requests.get(f"{BASE}/agmarknet/commodities", headers=H, timeout=60)
comms = (r.json().get("output", {}).get("data", []) if r.ok else [])
report("commodities", {"status": r.status_code, "time_s": timed(r),
                       "count": len(comms) if r.ok else r.text[:200]})
onion = next((c for c in comms if c["commodity_name"].lower() == "onion"), None)
report("onion_id", onion)

# --- 2. geographies -----------------------------------------------------
r = requests.get(f"{BASE}/agmarknet/geographies", headers=H, timeout=60)
report("geographies_status", {"status": r.status_code, "time_s": timed(r)})
geo = (r.json().get("output", {}).get("data", []) if r.ok else [])
mh = next((s for s in geo if s.get("census_state_name") == "Maharashtra"), None)
report("maharashtra_state_id", mh and mh["census_state_id"])
pune = next((d for d in geo
             if d.get("census_district_name", "").lower() == "pune"
             and d.get("census_state_id") == (mh or {}).get("census_state_id")), None)
report("pune_district", pune)

# --- 3. markets ---------------------------------------------------------
body = {"commodity_id": onion["commodity_id"], "state_id": mh["census_state_id"],
        "district_id": pune["census_district_id"]}
r = requests.post(f"{BASE}/agmarknet/markets", headers=H, json=body, timeout=60)
mkt_data = (r.json().get("output", {}).get("data", []) if r.ok else [])
if isinstance(mkt_data, dict):
    mkt_data = mkt_data.get("markets", [])
report("markets", {"status": r.status_code, "time_s": timed(r),
                   "count": len(mkt_data),
                   "pimpri": [m for m in mkt_data
                              if "pimpri" in json.dumps(m).lower()],
                   "sample": mkt_data[:3],
                   "err": None if r.ok else r.text[:300]})
t = next((m for m in mkt_data if "pimpri" in json.dumps(m).lower()), None)

# --- 4+5. prices & quantities, full year --------------------------------
pbody = {"commodity_id": onion["commodity_id"], "state_id": mh["census_state_id"],
         "district_id": [pune["census_district_id"]], "market_id": [t["market_id"]],
         "from_date": "2024-01-01", "to_date": "2024-12-31"}
report("request_body", redact(pbody))

r = requests.post(f"{BASE}/agmarknet/prices", headers=H, json=pbody, timeout=180)
data = (r.json().get("output", {}).get("data", []) if r.ok else [])
report("prices_year", {
    "status": r.status_code, "time_s": timed(r), "records": len(data),
    "first": data[0] if data else None, "last": data[-1] if data else None,
    "fields": sorted(data[0].keys()) if data else None,
    "rate_headers": {k: v for k, v in r.headers.items()
                     if any(w in k.lower() for w in ("rate", "limit", "retry", "quota"))},
    "err": None if r.ok else r.text[:300]})

r = requests.post(f"{BASE}/agmarknet/quantities", headers=H, json=pbody, timeout=180)
qdata = (r.json().get("output", {}).get("data", []) if r.ok else [])
report("quantities_year", {
    "status": r.status_code, "time_s": timed(r), "records": len(qdata),
    "first": qdata[0] if qdata else None, "last": qdata[-1] if qdata else None,
    "fields": sorted(qdata[0].keys()) if qdata else None,
    "err": None if r.ok else r.text[:300]})

# --- 6. anonymous comparison -------------------------------------------
try:
    r = requests.get(f"{ANON}/prices", timeout=120, params={
        "commodity": "Onion", "state": "Maharashtra", "district": "Pune",
        "market": "Pune(Pimpri) Apmc",
        "start_date": "2024-01-01", "end_date": "2024-12-31"})
    anon = r.json() if r.ok else {}
    recs = anon if isinstance(anon, list) else anon.get("data", anon)
    report("anonymous_prices", {
        "status": r.status_code, "time_s": timed(r),
        "records": len(recs) if isinstance(recs, list) else "?",
        "sample": redact(recs[:2] if isinstance(recs, list) else recs)[:500]})
except Exception as e:
    report("anonymous_prices", {"error": str(e)})

with open("ceda_api_diag_result.json", "w", encoding="utf-8") as f:
    f.write(redact(RESULT))
print("saved -> ceda_api_diag_result.json")

