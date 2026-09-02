"""One-off pre-migration check of the real production DuckDB (read-only)."""
import duckdb

con = duckdb.connect("backend/demand_forecasting/data/mandi_data.duckdb", read_only=True)
total = con.execute("SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
print("PRE-MIGRATION rows:", total)
print("per source:", con.execute(
    "SELECT source, COUNT(*) FROM daily_mandi_prices GROUP BY source"
).fetchall())
info = con.execute("PRAGMA table_info('daily_mandi_prices')").fetchall()
pk_cols = [r[1] for r in info if r[5]]
print("current PK columns:", pk_cols)
print("has modal_price_type:", "modal_price_type" in {r[1] for r in info})
print("has state_raw:", "state_raw" in {r[1] for r in info})
con.close()
