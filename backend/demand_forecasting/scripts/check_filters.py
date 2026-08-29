"""Empirical check: which filters were used by past collection runs."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import duckdb

con = duckdb.connect("backend/demand_forecasting/data/mandi_data.duckdb", read_only=True)
print("data.gov.in commodities:", con.execute(
    "SELECT commodity, COUNT(*) FROM daily_mandi_prices WHERE source='data.gov.in' GROUP BY commodity ORDER BY 2 DESC LIMIT 10"
).fetchall())
print()
print("data.gov.in states:", con.execute(
    "SELECT state, COUNT(*) FROM daily_mandi_prices WHERE source='data.gov.in' GROUP BY state ORDER BY 2 DESC LIMIT 5"
).fetchall())
print()
print("data.gov.in districts (top 5):", con.execute(
    "SELECT district, COUNT(*) FROM daily_mandi_prices WHERE source='data.gov.in' GROUP BY district ORDER BY 2 DESC LIMIT 5"
).fetchall())
print()
print("CEDA commodity/state combos:", con.execute(
    "SELECT commodity, state, COUNT(*) FROM daily_mandi_prices WHERE source='Agmarknet-CEDA' GROUP BY commodity, state ORDER BY 3 DESC LIMIT 10"
).fetchall())
print()
print("Job audit trail:", con.execute(
    "SELECT source, commodity, state, start_date, end_date, records_fetched FROM collection_jobs ORDER BY started_at DESC LIMIT 15"
).fetchall() if con.execute("SELECT COUNT(*) FROM duckdb_tables() WHERE table_name='collection_jobs'").fetchone()[0] else "no jobs table")
con.close()
