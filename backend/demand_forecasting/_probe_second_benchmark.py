"""Light, resume-able, market-level CEDA second-benchmark probe.

For each candidate commodity/state/district it runs ONE 2024 district-aggregate
probe (prices + quantities = 2 requests) and derives per-market coverage, then
reports the SINGLE most-active market in that district -- comparable to the
Onion/Pune(Pimpri) single-market baseline (288 prices / 237 arrivals, 2024).

Budget: 3 catalog + 2*13 (incl control) + ~4 winner span ~= 33 req/hr (< 40).
Credential read ONLY from CEDA_API_KEY env.
"""
import json
import os
import sys
from collections import defaultdict
from datetime import datetime

from data_collector.client_ceda import CedaAgmarknetClient, CedaApiKeyError
from data_collector.config import default_config
from data_collector.models import CollectionFilter

START, END = "2024-01-01", "2024-12-31"
DAYS_IN_WINDOW = 366
STATE_FILE = "_second_benchmark_probe.json"
COMMODITY_ALIASES = {"soybean": "soyabean"}

CANDIDATES = [
    ("Soybean", "Madhya Pradesh", ["Indore", "Ujjain", "Jabalpur"]),
    ("Soybean", "Rajasthan", ["Kota", "Bundi", "Jodhpur"]),
    ("Wheat", "Punjab", ["Amritsar", "Ludhiana", "Moga"]),
    ("Wheat", "Uttar Pradesh", ["Kanpur Nagar", "Varanasi", "Lucknow"]),
    ("Rice", "West Bengal", ["Bardhaman", "North 24 Parganas", "Nadia", "Hooghly"]),
    ("Rice", "Andhra Pradesh", ["Anantapur", "Chittoor", "Guntur"]),
    ("Potato", "West Bengal", ["Bardhaman", "Nadia", "Hooghly"]),
    ("Potato", "Uttar Pradesh", ["Varanasi", "Kanpur Nagar", "Lucknow"]),
    ("Tomato", "Karnataka", ["Bangalore", "Mysore", "Ballari"]),
    ("Tomato", "Andhra Pradesh", ["Anantapur", "Chittoor", "Guntur"]),
    ("Maize", "Bihar", ["Patna", "Gopalganj", "Samastipur"]),
    ("Maize", "Karnataka", ["Mysore", "Bellary", "Bangalore"]),
]
CONTROL = ("Onion", "Maharashtra", ["Pune", "Mumbai", "Nashik"])


def match_commodity(comms, name):
    n = name.lower()
    if n in comms:
        return comms[n]
    n = COMMODITY_ALIASES.get(n, n)
    if n in comms:
        return comms[n]
    for cname, cid in comms.items():
        if n in cname or n[:4] in cname or cname[:4] in n:
            return cid
    return None


def resolve(client):
    comms_rows = client.get_commodities()
    comms = {c["commodity_name"].lower(): c["commodity_id"] for c in comms_rows
             if c.get("commodity_id") is not None and c.get("commodity_name")}
    states = {}
    districts = defaultdict(list)
    for g in client.get_geographies():
        s = g.get("census_state_name"); sid = g.get("census_state_id")
        if sid is not None and s:
            states.setdefault(s.lower(), sid)
            districts[sid].append(g)
    id_to_name = {c["commodity_id"]: c["commodity_name"] for c in comms_rows
                  if c.get("commodity_id") is not None and c.get("commodity_name")}
    return comms, states, districts, id_to_name


def pick_district(districts, preferred):
    for g in districts:
        nm = (g.get("census_district_name") or "")
        if preferred and preferred.lower() in nm.lower():
            return g
    return districts[0] if districts else None


def _to_date(d):
    if not d:
        return None
    try:
        return datetime.strptime(str(d)[:10], "%Y-%m-%d")
    except Exception:
        return None


#__SPLIT1__


def probe(client, commodity, state, district_row, start=START, end=END):
    """District-aggregate probe; reports metrics for the single most-active market."""
    recs, anom = client.fetch_records(CollectionFilter(
        commodity=commodity, state=state,
        district=district_row["census_district_name"],
        market=None, start_date=start, end_date=end))
    mk_price, mk_arr, mk_dates, all_dates = {}, {}, defaultdict(set), []
    for r in recs:
        m = getattr(r, "market_name", None) or getattr(r, "market", None)
        dobj = _to_date(getattr(r, "arrival_date", None) or getattr(r, "date", None))
        if dobj:
            all_dates.append(dobj)
        has_p = getattr(r, "modal_price", None) is not None
        has_a = getattr(r, "arrival_quantity", None) is not None
        if m:
            if has_p:
                mk_price[m] = mk_price.get(m, 0) + 1
            if has_a:
                mk_arr[m] = mk_arr.get(m, 0) + 1
            if dobj:
                mk_dates[m].add(dobj)
    distinct_dates = set(all_dates)
    span_days = (max(all_dates) - min(all_dates)).days if all_dates else 0
    if mk_price:
        top = max(mk_price, key=lambda m: mk_price[m] + mk_arr.get(m, 0))
    elif mk_arr:
        top = max(mk_arr, key=lambda m: mk_arr[m])
    else:
        top = None
    top_p = mk_price.get(top, 0); top_a = mk_arr.get(top, 0)
    ts = sorted(mk_dates[top]) if top and mk_dates.get(top) else []
    span_market = (ts[-1] - ts[0]).days if ts else 0
    return {
        "commodity": commodity, "state": state,
        "district": district_row["census_district_name"],
        "market": top,
        "window_days": DAYS_IN_WINDOW,
        "price_records": top_p, "arrival_records": top_a,
        "price_coverage": round(top_p / DAYS_IN_WINDOW, 3),
        "arrival_coverage": round(top_a / DAYS_IN_WINDOW, 3),
        "density": round(len(distinct_dates) / DAYS_IN_WINDOW, 3),
        "distinct_dates": len(distinct_dates),
        "span_days_2024": span_market,
        "span_years_2024": round(span_market / 365.25, 2),
        "n_markets_in_district": len(mk_price) + len(mk_arr),
        "top_market_records": top_p + top_a,
        "total_records": len(recs),
        "anomalies": anom,
    }


def _save(out):
    ranked = sorted([v for v in out["candidates"].values()
                     if v.get("role") == "candidate"],
                    key=lambda r: (r["arrival_coverage"], r["price_coverage"],
                                   r["span_years_2024"], r["density"]), reverse=True)
    out["top10"] = ranked[:10]
    json.dump(out, open(STATE_FILE, "w"), indent=2, default=str)


def _load_state():
    try:
        d = json.load(open(STATE_FILE))
        for k in ("control_current", "candidates", "top10", "winner", "winner_span_full"):
            d.setdefault(k, None if k in ("control_current", "winner", "winner_span_full") else ({} if k == "candidates" else []))
        return d
    except Exception:
        return {"control_current": None, "candidates": {}, "top10": [],
                "winner": None, "winner_span_full": None}


#__SPLIT2__


def run() -> int:
    key = os.environ.get("CEDA_API_KEY", "")
    if not key.strip():
        print("CEDA_API_KEY is not set. Export it before running:\n"
              "  PowerShell : $env:CEDA_API_KEY='your_key' ; python _probe_second_benchmark.py\n"
              "  Linux/macOS: export CEDA_API_KEY=your_key ; python _probe_second_benchmark.py\n"
              "Key via CEDA API registration (api.ceda.ashoka.edu.in/documentation/).")
        return 127
    client = CedaAgmarknetClient(default_config, api_key=key)
    comms, states, districts, id_to_name = resolve(client)
    print("Catalog loaded: %d commodities, %d states." % (len(comms), len(states)), flush=True)
    out = _load_state()

    if not out["control_current"]:
        cid = match_commodity(comms, CONTROL[0])
        sid = states.get(CONTROL[1].lower())
        d = pick_district(districts.get(sid, []), CONTROL[2][0]) if sid else None
        if cid and sid and d:
            c = probe(client, id_to_name.get(cid, CONTROL[0]), CONTROL[1], d); c["role"] = "control"
            out["control_current"] = c; _save(out)
            print("CONTROL %s/%s/%s 2024 top-market=%s -> price=%d (%.0f%%) arrival=%d (%.0f%%) span=%dd"
                  % (c["commodity"], c["state"], c["district"], c["market"],
                     c["price_records"], c["price_coverage"] * 100,
                     c["arrival_records"], c["arrival_coverage"] * 100, c["span_days_2024"]), flush=True)
        else:
            print("CONTROL could not resolve", flush=True)

    for commodity, state, prefs in CANDIDATES:
        cid = match_commodity(comms, commodity)
        sid = states.get(state.lower())
        if cid is None:
            print("SKIP %s: commodity not in catalog" % commodity, flush=True); continue
        if sid is None:
            print("SKIP %s/%s: state not in catalog" % (commodity, state), flush=True); continue
        d = pick_district(districts.get(sid, []), prefs[0] if prefs else None)
        if d is None:
            print("SKIP %s/%s: no district resolved" % (commodity, state), flush=True); continue
        k = "%s|%s|%s" % (commodity, state, d["census_district_name"])
        if k in out["candidates"]:
            print("RESUME %s/%s/%s" % k, flush=True); continue
        try:
            c = probe(client, id_to_name.get(cid, commodity), state, d)
        except CedaApiKeyError as ex:
            print("AUTH ERROR:", ex); return 1
        c["role"] = "candidate"
        out["candidates"][k] = c; _save(out)
        print("CAND %s/%s/%s market=%s | price=%d (%.0f%%) arrival=%d (%.0f%%) "
              "density=%.0f%% span=%dd mkts=%d top=%d"
              % (c["commodity"], c["state"], c["district"], c["market"],
                 c["price_records"], c["price_coverage"] * 100,
                 c["arrival_records"], c["arrival_coverage"] * 100,
                 c["density"] * 100, c["span_days_2024"], c["n_markets_in_district"],
                 c["top_market_records"]), flush=True)

    ranked = sorted([v for v in out["candidates"].values() if v.get("role") == "candidate"],
                    key=lambda r: (r["arrival_coverage"], r["price_coverage"],
                                   r["span_years_2024"], r["density"]), reverse=True)
    out["top10"] = ranked[:10]
    _save(out)
    print("\n=== TOP 10 CANDIDATES (2024 single most-active market per district) ===", flush=True)
    print("%-10s %-15s %-19s %-17s %8s %8s %8s %9s" % ("comm", "state", "district", "market", "prcov%", "arcov%", "density", "span(y)"), flush=True)
    for r in ranked[:10]:
        print("%-10s %-15s %-19s %-17s %7.0f%% %7.0f%% %7.0f%% %9.2f" % (
            r["commodity"], r["state"], r["district"], r["market"] or "-",
            r["price_coverage"] * 100, r["arrival_coverage"] * 100,
            r["density"] * 100, r["span_years_2024"]), flush=True)

    if ranked and not out.get("winner_span_full"):
        w = ranked[0]; out["winner"] = w; _save(out)
        print("\nWinner historical-span probe: %s/%s/%s/%s (2019 & 2025)" % (
            w["commodity"], w["state"], w["district"], w["market"]), flush=True)
        span_full = {}
        for yr in (2019, 2025):
            try:
                recs, _ = client.fetch_records(CollectionFilter(
                    commodity=w["commodity"], state=w["state"], district=w["district"],
                    market=w["market"], start_date="%d-01-01" % yr, end_date="%d-12-31" % yr))
                wd = [_to_date(getattr(r, "arrival_date", None)) for r in recs]
                wd = [x for x in wd if x]
                span_full[yr] = {"active_days": len(set(wd)), "first": min(wd) if wd else None,
                                 "last": max(wd) if wd else None, "records": len(recs)}
                print("  %d: active=%d days, span=%s..%s, records=%d" % (
                    yr, len(set(wd)), min(wd) if wd else None, max(wd) if wd else None, len(recs)), flush=True)
            except Exception as e:
                span_full[yr] = {"error": repr(e)}; print("  %d: skipped (%r)" % (yr, e), flush=True)
        out["winner_span_full"] = span_full; _save(out)
    _save(out)
    print("\nSaved %s" % STATE_FILE, flush=True)
    return 0


main = run

if __name__ == "__main__":
    sys.exit(run())


