"""Resumable rewrite writer (part 2): run() + main guard, appends to the probe."""
src = r'''def run() -> int:
    key = os.environ.get("CEDA_API_KEY", "")
    if not key.strip():
        print("CEDA_API_KEY is not set. Export it before running:\n"
              "  PowerShell : $env:CEDA_API_KEY='your_key' ; python _probe_second_benchmark.py\n"
              "  Linux/macOS: export CEDA_API_KEY=your_key ; python _probe_second_benchmark.py", flush=True)
        return 127
    client = CedaAgmarknetClient(default_config, api_key=key)
    comms, states, districts = resolve(client)
    print("Catalog loaded: %d commodities, %d states." % (len(comms), len(states)), flush=True)
    out = _load_state()

    # Control row (Onion/MH/Pune), same 2024 district-aggregate method.
    if not out["control_current"]:
        cid = comms.get(CONTROL[0].lower()); sid = states.get(CONTROL[1].lower())
        d = pick_district(districts.get(sid, []), CONTROL[2][0])
        if cid and sid and d:
            c = probe(client, CONTROL[0], CONTROL[1], d); c["role"] = "control"
            out["control_current"] = c; _save(out)
            print("CONTROL %s/%s/%s 2024 -> price=%d (%.0f%%) arrival=%d (%.0f%%) span=%dd"
                  % (c["commodity"], c["state"], c["district"], c["price_records"],
                     c["price_coverage"] * 100, c["arrival_records"],
                     c["arrival_coverage"] * 100, c["span_days_2024"]), flush=True)

    # Candidate probes (resume-able: skipped if already in saved state).
    for commodity, state, prefs in CANDIDATES:
        cid = comms.get(commodity.lower()); sid = states.get(state.lower())
        if cid is None:
            print("SKIP %s: commodity not in catalog" % commodity, flush=True); continue
        if sid is None:
            print("SKIP %s/%s: state not in catalog" % (commodity, state), flush=True); continue
        d = pick_district(districts.get(sid, []), prefs[0])
        if d is None:
            print("SKIP %s/%s: no district resolved" % (commodity, state), flush=True); continue
        k = (commodity, state, d["census_district_name"])
        if k in out["candidates"]:
            print("RESUME skip %s/%s/%s" % k, flush=True); continue
        try:
            c = probe(client, commodity, state, d)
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

    ranked = out["top10"]
    print("\n=== TOP 10 CANDIDATES (2024 district aggregate, same method as control) ===", flush=True)
    print("%-9s %-15s %-19s %-17s %8s %8s %8s %9s" % ("comm", "state", "district", "market", "prcov%", "arcov%", "density", "span(y)"), flush=True)
    for r in ranked:
        print("%-9s %-15s %-19s %-17s %7.0f%% %7.0f%% %7.0f%% %9.2f" % (
            r["commodity"], r["state"], r["district"], r["market"] or "-",
            r["price_coverage"] * 100, r["arrival_coverage"] * 100,
            r["density"] * 100, r["span_years_2024"]), flush=True)

    # Winner historical-span probe (2019 & 2025) -- resumable.
    if ranked and not out["winner_span_full"]:
        w = ranked[0]; out["winner"] = w; _save(out)
        print("\nWinner historical-span probe: %s/%s/%s/%s (2019 & 2025)\n" % (
            w["commodity"], w["state"], w["district"], w["market"]), flush=True)
        span_full = {}
        for yr in (2019, 2025):
            try:
                recs, _ = client.fetch_records(CollectionFilter(
                    commodity=w["commodity"], state=w["state"], district=w["district"],
                    market=w["market"], start_date="%d-01-01" % yr, end_date="%d-12-31" % yr))
                wd = [r.date for r in recs
                      if getattr(r, "modal_price", None) is not None
                      or getattr(r, "arrival_quantity", None) is not None]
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
    import sys
    sys.exit(run())
'''


with open("_probe_second_benchmark.py", "a", encoding="utf-8") as f:
    f.write("\n\n")
    f.write(src)
print("part2 appended:", len(src), "chars")
