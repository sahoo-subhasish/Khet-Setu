"""Current DB state: totals, per-source, recent retrievals, and intake dates."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import duckdb

con = duckdb.connect("backend/demand_forecasting/data/mandi_data.duckdb", read_only=True)
print("Total:", con.execute("SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0])
print("\nPer source with retrieved_at date:")
print(con.execute(
    "SELECT source, CAST(retrieved_at AS DATE) AS retr, COUNT(*) "
    "FROM daily_mandi_prices GROUP BY source, retr ORDER BY retr"
).df().to_string(index=False))
print("\nPer-month arrival counts (whole DB):")
print(con.execute(
    "SELECT strftime(arrival_date, '%Y-%m') AS ym, source, COUNT(*) AS n "
    "FROM daily_mandi_prices GROUP BY ym, source ORDER BY ym, source"
).df().to_string(index=False))
print("\nArrival quantity made:")
print(con.execute(
    "SELECT source, COUNT(arrival_quantity) AS with_qty, COUNT(*) AS total "
    "FROM daily_mandi_prices GROUP BY source"
).df().to_string(index=False))
con.close()