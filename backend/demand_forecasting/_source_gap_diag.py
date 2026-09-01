"""TEMP diagnostic: source date ranges + CEDA-vs-DataGov overlap for the
benchmark series. Local DuckDB read-only; NO API calls."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import duckdb  # noqa: E402

con = duckdb.connect("data/mandi_data.duckdb", read_only=True)
q = """
SELECT source, COUNT(*) n, MIN(arrival_date) first_d, MAX(arrival_date) last_d,
       COUNT(DISTINCT arrival_date) AS days, MIN(price_unit) AS pu,
       MIN(quantity_unit) AS qu
FROM daily_mandi_prices
WHERE LOWER(commodity)='onion' AND LOWER(state)='maharashtra'
  AND LOWER(district)='pune' AND LOWER(market) LIKE '%pimpri%'
GROUP BY source ORDER BY source
"""
print(con.execute(q).df().to_string(index=False))

ov = """
SELECT a.arrival_date,
       a.modal_price AS ceda_price, b.modal_price AS datagov_price,
       a.modal_price - b.modal_price AS diff,
       a.modal_price / NULLIF(b.modal_price, 0) AS ratio,
       a.arrival_quantity AS ceda_qty, b.arrival_quantity AS datagov_qty
FROM daily_mandi_prices a
JOIN daily_mandi_prices b
  ON a.arrival_date = b.arrival_date
 AND LOWER(a.commodity)=LOWER(b.commodity) AND LOWER(a.state)=LOWER(b.state)
 AND LOWER(a.district)=LOWER(b.district) AND LOWER(a.market)=LOWER(b.market)
WHERE LOWER(a.commodity)='onion' AND LOWER(a.state)='maharashtra'
  AND LOWER(a.district)='pune' AND LOWER(a.market) LIKE '%pimpri%'
  AND a.source LIKE '%CEDA%' AND b.source NOT LIKE '%CEDA%'
ORDER BY a.arrival_date
"""
df = con.execute(ov).df()
print("\noverlap days (CEDA vs DataGov, same series):", len(df))
if len(df):
    print(df.head(8).to_string(index=False))
    print("price diff  mean=%.2f median=%.2f std=%.2f"
          % (df["diff"].mean(), df["diff"].median(), df["diff"].std()))
    print("price ratio mean=%.4f median=%.4f p05=%.4f p95=%.4f"
          % (df["ratio"].mean(), df["ratio"].median(),
             df["ratio"].quantile(.05), df["ratio"].quantile(.95)))
    print("qty non-null: ceda=%d datagov=%d"
          % (df["ceda_qty"].notna().sum(), df["datagov_qty"].notna().sum()))
con.close()
