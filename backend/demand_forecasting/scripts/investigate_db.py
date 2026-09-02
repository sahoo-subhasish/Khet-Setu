"""
Local data investigation: per-source coverage and arrival-quantity presence
in the production DuckDB. Run from the repository root.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import duckdb

DB = Path(__file__).resolve().parents[1] / "data" / "mandi_data.duckdb"
con = duckdb.connect(str(DB), read_only=True)

print("=== PER-SOURCE COVERAGE ===")
df = con.execute(
    """
    SELECT source, MIN(arrival_date) AS first_date, MAX(arrival_date) AS last_date,
           COUNT(*) AS n,
           SUM(CASE WHEN arrival_quantity IS NOT NULL THEN 1 ELSE 0 END) AS with_qty
    FROM daily_mandi_prices GROUP BY source ORDER BY source
    """
).df()
print(df.to_string(index=False))

print("\n=== MONTHLY RECORD COUNTS SINCE 2025-06 (by source) ===")
df = con.execute(
    """
    SELECT strftime(arrival_date, '%Y-%m') AS ym, source, COUNT(*) AS n
    FROM daily_mandi_prices WHERE arrival_date >= '2025-06-01'
    GROUP BY ym, source ORDER BY ym, source
    """
).df()
print(df.to_string(index=False))

print("\n=== ARRIVAL QUANTITY SUMMARY (by source) ===")
df = con.execute(
    """
    SELECT source, quantity_unit, COUNT(*) AS n,
           COUNT(arrival_quantity) AS non_null_qty,
           MIN(arrival_quantity) AS min_qty, MAX(arrival_quantity) AS max_qty
    FROM daily_mandi_prices GROUP BY source, quantity_unit
    """
).df()
print(df.to_string(index=False))

print("\n=== SAMPLE RAW SOURCE SPELLINGS (one record per source) ===")
for src in con.execute("SELECT DISTINCT source FROM daily_mandi_prices").fetchall():
    row = con.execute(
        "SELECT state_raw, district_raw, market_raw, commodity_raw, variety_raw FROM daily_mandi_prices WHERE source = ? LIMIT 1",
        [src[0]],
    ).fetchone()
    print(f"  {src[0]}: {row}")

print("\n=== SAMPLE RECORDS NEAR EACH SOURCE'S LATEST DATE ===")
for src, last in con.execute(
    "SELECT source, MAX(arrival_date) FROM daily_mandi_prices GROUP BY source"
).fetchall():
    df = con.execute(
        "SELECT arrival_date, commodity, market, min_price, modal_price, max_price, arrival_quantity, quantity_unit, variety, grade FROM daily_mandi_prices WHERE source = ? AND arrival_date >= ? - INTERVAL 3 DAY ORDER BY arrival_date DESC LIMIT 3",
        [src, last],
    ).df()
    print(f"\n  Source: {src} (latest {last})")
    print(df.to_string(index=False))

print("\n=== EMPIRICAL SCHEMA EVIDENCE: variety/grade distinct values per source ===")
for src in con.execute("SELECT DISTINCT source FROM daily_mandi_prices").fetchall():
    v = con.execute(
        "SELECT COUNT(DISTINCT variety) AS dv, SUM(CASE WHEN variety = 'Standard' THEN 1 ELSE 0 END) AS std_variety FROM daily_mandi_prices WHERE source = ?",
        [src[0]],
    ).fetchone()
    g = con.execute(
        "SELECT COUNT(DISTINCT grade) AS dg, SUM(CASE WHEN grade = 'FAQ' THEN 1 ELSE 0 END) AS faq_grade FROM daily_mandi_prices WHERE source = ?",
        [src[0]],
    ).fetchone()
    print(f"  {src[0]}: distinct varieties={v[0]} (default-'Standard' rows={v[1]}), "
          f"distinct grades={g[0]} (default-'FAQ' rows={g[1]})")
    top_v = con.execute(
        "SELECT variety, COUNT(*) AS n FROM daily_mandi_prices WHERE source = ? GROUP BY variety ORDER BY n DESC LIMIT 5",
        [src[0]],
    ).fetchall()
    print(f"    top varieties: {top_v}")
    top_g = con.execute(
        "SELECT grade, COUNT(*) AS n FROM daily_mandi_prices WHERE source = ? GROUP BY grade ORDER BY n DESC LIMIT 5",
        [src[0]],
    ).fetchall()
    print(f"    top grades: {top_g}")

print("\n=== MODAL PRICE TYPE DISTRIBUTION (by source) ===")
df = con.execute(
    """
    SELECT source, modal_price_type, COUNT(*) AS n,
           ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY source), 1) AS pct
    FROM daily_mandi_prices GROUP BY source, modal_price_type ORDER BY source
    """
).df()
print(df.to_string(index=False))

print("\n=== CEDA DATA VINTAGE: monthly counts (whole history) ===")
df = con.execute(
    """
    SELECT strftime(arrival_date, '%Y-%m') AS ym, COUNT(*) AS n
    FROM daily_mandi_prices WHERE source = 'Agmarknet-CEDA'
    GROUP BY ym ORDER BY ym
    """
).df()
print(df.to_string(index=False))

con.close()
