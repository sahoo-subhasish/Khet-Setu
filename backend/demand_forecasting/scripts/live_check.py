"""
Live verification script: fetches crop prices (min/max/modal) from mandis
across India for a specific time period and writes results to a file.
"""
import sys
import io
import logging

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
logging.basicConfig(level=logging.WARNING)

from backend.demand_forecasting.data_collector.collector import MandiDataCollector
from backend.demand_forecasting.data_collector.client_ceda import CedaAgmarknetClient

out = []

def log(msg):
    out.append(str(msg))

# ---- Test 1: data.gov.in historical date-range fetch (Onion, Maharashtra) ----
log("=" * 70)
log("TEST 1: data.gov.in - Onion / Maharashtra / 2026-08-20 to 2026-08-22")
log("=" * 70)
try:
    c = MandiDataCollector()
    r = c.collect_historical(
        commodity="Onion", state="Maharashtra",
        start_date="2026-08-20", end_date="2026-08-22", source="datagov",
    )
    log(f"valid_records={r.valid_records} anomalies={r.anomalous_records} sources={r.sources_used} err={r.error_message}")
    for rec in r.records[:5]:
        d = rec.to_dict()
        log(f"  {d['arrival_date']} | {d['state']} | {d['district']} | {d['market']} | {d['commodity']} | min={d['min_price']} modal={d['modal_price']} max={d['max_price']} qty={d['arrival_quantity']}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

# ---- Test 2: data.gov.in latest all-India fetch ----
log("")
log("=" * 70)
log("TEST 2: data.gov.in - fetch-latest (all India, limit 300)")
log("=" * 70)
try:
    c2 = MandiDataCollector()
    r2 = c2.collect_latest(limit=300)
    log(f"valid_records={r2.valid_records} sources={r2.sources_used} err={r2.error_message}")
    states = sorted({rec.state for rec in r2.records if rec.state})
    log(f"states covered ({len(states)}): {states[:35]}")
    for rec in r2.records[:5]:
        d = rec.to_dict()
        log(f"  {d['arrival_date']} | {d['state']} | {d['market']} | {d['commodity']} | min={d['min_price']} modal={d['modal_price']} max={d['max_price']}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

# ---- Test 3: CEDA states & commodities catalogs ----
log("")
log("=" * 70)
log("TEST 3: CEDA catalog - states & commodities")
log("=" * 70)
try:
    ceda = CedaAgmarknetClient()
    states = ceda.get_states()
    commodities = ceda.get_commodities()
    log(f"states fetched: {len(states)}; commodities fetched: {len(commodities)}")
    if states:
        log(f"sample states: {[s.get('census_state_name') for s in states[:10]]}")
    if commodities:
        log(f"sample commodities: {[c.get('commodity_disp_name') for c in commodities[:10]]}")
    sid = ceda.find_state_id("Maharashtra")
    cid = ceda.find_commodity_id("Onion")
    log(f"find_state_id('Maharashtra')={sid}; find_commodity_id('Onion')={cid}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

# ---- Test 4: CEDA historical fetch (Onion, Maharashtra, 1 week) ----
log("")
log("=" * 70)
log("TEST 4: CEDA - Onion / Maharashtra / 2026-08-10 to 2026-08-17")
log("=" * 70)
try:
    c3 = MandiDataCollector()
    r3 = c3.collect_historical(
        commodity="Onion", state="Maharashtra",
        start_date="2026-08-10", end_date="2026-08-17", source="ceda",
    )
    log(f"valid_records={r3.valid_records} anomalies={r3.anomalous_records} sources={r3.sources_used} err={r3.error_message}")
    for rec in r3.records[:5]:
        d = rec.to_dict()
        log(f"  {d['arrival_date']} | {d['state']} | {d['district']} | {d['market']} | {d['commodity']} | min={d['min_price']} modal={d['modal_price']} max={d['max_price']} qty={d['arrival_quantity']}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

# ---- Test 5: storage round-trip + query by time period ----
log("")
log("=" * 70)
log("TEST 5: DuckDB query by time period")
log("=" * 70)
try:
    from backend.demand_forecasting.data_collector.storage import StorageEngine
    st = StorageEngine()
    df = st.query_prices(commodity="Onion", state="Maharashtra", start_date="2026-08-01", end_date="2026-08-31", limit=10)
    log(f"query rows: {len(df)}")
    if not df.empty:
        log(df[["arrival_date", "state", "market", "commodity", "min_price", "modal_price", "max_price"]].head(5).to_string(index=False))
    log(f"stats: {st.get_summary_stats()}")
except Exception as e:
    log(f"EXCEPTION: {type(e).__name__}: {e}")

with open("backend/demand_forecasting/scripts/live_check_output.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(out))
print("DONE")
