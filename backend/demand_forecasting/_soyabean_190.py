"""TEMPORARY two-request diagnostic: Soyabean / MP / market_id 190, full 2024.

Exactly ONE POST /agmarknet/prices and ONE POST /agmarknet/quantities.
No district filter, no other districts, no retries (single attempt each),
no production/database/forecasting changes. Reads CEDA_API_KEY from env.
"""
import json
import os
import sys
import time
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data_collector.client_ceda import CedaAgmarknetClient  # noqa: E402
from data_collector.config import default_config  # noqa: E402

COMMODITY_ID, STATE_ID, MARKET_ID = 13, 23, 190
START, END = "2024-01-01", "2024-12-31"

if not os.environ.get("CEDA_API_KEY", "").strip():
    sys.exit("CEDA_API_KEY is not set.")

sys.stdout = sys.stderr = open("_soyabean_190.log", "w", buffering=1, encoding="utf-8")
client = CedaAgmarknetClient(default_config, api_key=os.environ["CEDA_API_KEY"])

payload = {"commodity_id": COMMODITY_ID, "state_id": STATE_ID,
           "market_id": [MARKET_ID], "from_date": START, "to_date": END}
out = {"payload": payload, "requests": []}

for endpoint in ("prices", "quantities"):
    url = client._base() + "/agmarknet/" + endpoint
    t0 = time.time()
    try:
        resp = client.session.post(url, json=payload,
                                   timeout=client.config.REQUEST_TIMEOUT)
    except Exception as ex:
        print("%s -> EXCEPTION %r" % (endpoint, ex))
        out["requests"].append({"endpoint": endpoint, "error": repr(ex)})
        print("\nSTOP: %s failed." % endpoint)
        json.dump(out, open("_soyabean_190.json", "w"), indent=2)
        sys.exit(1)
    dt = time.time() - t0
    print("%s -> HTTP %s in %.1fs" % (endpoint, resp.status_code, dt))
    if resp.status_code != 200:
        print("Body: %s" % resp.text[:500])
        out["requests"].append({"endpoint": endpoint, "status": resp.status_code,
                                "seconds": round(dt, 1),
                                "error": resp.text[:500]})
        print("\nSTOP: %s returned HTTP %s." % (endpoint, resp.status_code))
        json.dump(out, open("_soyabean_190.json", "w"), indent=2)
        sys.exit(1)
    client._update_rate_limit(resp.headers)
    rows = client._extract_rows(resp.json())
    dates = sorted({str(r.get("date") or r.get("arrival_date") or "")[:10]
                    for r in rows if r.get("date") or r.get("arrival_date")})
    mids = sorted({r.get("market_id") for r in rows
                   if r.get("market_id") is not None})
    qty = sum(1 for r in rows
              if (r.get("quantity") or r.get("qty") or r.get("arrival_quantity"))
              not in (None, "", 0))
    print("  rows=%d  first=%s  last=%s  distinct_dates=%d"
          % (len(rows), dates[0] if dates else None, dates[-1] if dates else None,
             len(dates)))
    print("  market_ids=%s  qty_present=%d" % (mids, qty))
    out["requests"].append({"endpoint": endpoint, "status": resp.status_code,
                            "seconds": round(dt, 1), "rows": len(rows),
                            "first_date": dates[0] if dates else None,
                            "last_date": dates[-1] if dates else None,
                            "distinct_dates": len(dates),
                            "market_ids": mids, "qty_present": qty})
    time.sleep(client.config.REQUEST_PACING_DELAY)

json.dump(out, open("_soyabean_190.json", "w"), indent=2)

pr = next((r for r in out["requests"] if r["endpoint"] == "prices"), {})
qr = next((r for r in out["requests"] if r["endpoint"] == "quantities"), {})
span = 0
if pr.get("distinct_dates") and qr.get("distinct_dates"):
    pass
days = 366
print("\n=== SUMMARY ===")
print("price rows   : %s (%.0f%% of %d days)" % (pr.get("rows"),
      (pr.get("rows") or 0) / days * 100, days))
print("quantity rows: %s (%.0f%%)" % (qr.get("rows"),
      (qr.get("rows") or 0) / days * 100, days))
print("price dates  : %s .. %s (%d distinct)" % (pr.get("first_date"),
      pr.get("last_date"), pr.get("distinct_dates") or 0))
print("qty dates    : %s .. %s (%d distinct)" % (qr.get("first_date"),
      qr.get("last_date"), qr.get("distinct_dates") or 0))
print("market_ids   : %s / %s" % (pr.get("market_ids"), qr.get("market_ids")))
print("market 190 preserved: %s / %s" % (
      pr.get("market_ids") == [MARKET_ID], qr.get("market_ids") == [MARKET_ID]))
print("Saved _soyabean_190.json")
