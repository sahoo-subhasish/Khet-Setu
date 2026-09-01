"""TEMPORARY diagnostic: list CEDA /agmarknet/markets for (Soyabean, Madhya Pradesh).

Calls ONLY the authenticated /markets endpoint -- never /prices or /quantities.
No district filter. Tries the scalar and list id forms accepted by the API.
Reads CEDA_API_KEY from the environment. Writes results to
_markets_diag_out.json and prints market_id/market_name pairs.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data_collector.client_ceda import CedaAgmarknetClient  # noqa: E402
from data_collector.config import default_config  # noqa: E402

COMMODITY, STATE = "Soyabean", "Madhya Pradesh"

key = os.environ.get("CEDA_API_KEY", "")
if not key.strip():
    sys.exit("CEDA_API_KEY is not set.")

# Self-log so a detached run's output is inspectable afterwards.
sys.stdout = sys.stderr = open("_markets_diag.log", "w", buffering=1, encoding="utf-8")


client = CedaAgmarknetClient(default_config, api_key=key)

comms = {c["commodity_name"].lower(): c["commodity_id"]
         for c in client.get_commodities()
         if c.get("commodity_id") is not None and c.get("commodity_name")}
cid = comms.get(COMMODITY.lower())
if cid is None:  # tolerate spelling variants (e.g. "Soybean")
    cid = next((v for k, v in comms.items() if "soyab" in k), None)
if cid is None:
    sys.exit("Commodity %r not in catalog" % COMMODITY)

states = {g["census_state_name"].lower(): g["census_state_id"]
          for g in client.get_geographies() if g.get("census_state_id")}
sid = states.get(STATE.lower())
if sid is None:
    sys.exit("State %r not in catalog" % STATE)

print("Resolved: commodity_id=%s state_id=%s" % (cid, sid))

out = {"commodity": COMMODITY, "commodity_id": cid,
       "state": STATE, "state_id": sid, "attempts": []}

# Scalar district_id is the accepted form (list form returns 0 rows, verified).
# Enumerate only the major Soyabean-belt districts of MP to stay in budget.
GEO = client.get_geographies()
mp = sorted({(g["census_district_id"], g["census_district_name"])
             for g in GEO
             if g.get("census_state_id") == sid
             and g.get("census_district_id") is not None})
print("MP districts in catalog (%d):" % len(mp))
for d, n in mp:
    print("  %-6s %s" % (d, n))
out["mp_districts"] = [{"district_id": d, "district_name": n} for d, n in mp]

WANT = ("indore", "ujjain", "dewas", "dhar", "shajapur", "rajgarh", "sehore",
        "vidisha", "bhopal", "harda", "hoshangabad", "narmadapuram",
        "khandwa", "khargone", "barwani", "badwani", "mandsaur", "neemuch")
targets = [(d, n) for d, n in mp if any(w in (n or "").lower() for w in WANT)][:14]
print("\nProbing %d Soyabean-belt districts: %s" % (
    len(targets), [n for _, n in targets]))
out["probed_districts"] = [n for _, n in targets]

markets = {}
for d, dname in targets:
    try:
        rows = client._post_with_retry("markets", {
            "commodity_id": cid, "state_id": sid,
            "district_id": d, "indicator": "price"})
    except Exception as ex:
        print("  %s (%s) -> ERROR %r" % (dname, d, ex))
        continue
    pairs = sorted({(r.get("market_id"), r.get("market_name"))
                    for r in rows
                    if r.get("market_id") is not None and r.get("market_name")},
                   key=lambda t: t[0])
    print("  %-14s (%s) -> %d markets" % (dname, d, len(pairs)))
    for m, n in pairs:
        print("      %-7s %s" % (m, n))
        markets[str(m)] = {"market_id": m, "market_name": n,
                           "district_id": d, "district_name": dname}
out["markets"] = list(markets.values())
out["n_markets"] = len(markets)

print("\n=== DISTINCT Soyabean / Madhya Pradesh markets: %d ===" % len(markets))
for m, v in sorted(markets.items(), key=lambda kv: (kv[1]["district_name"], kv[1]["market_name"])):
    print("%-7s  %-14s  %s" % (v["market_id"], v["district_name"], v["market_name"]))

json.dump(out, open("_markets_diag_out.json", "w"), indent=2)
print("\nSaved _markets_diag_out.json")


