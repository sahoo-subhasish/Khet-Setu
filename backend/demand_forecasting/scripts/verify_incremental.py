"""
Verifies repeated collector saves on a COPY of the real production DuckDB +
Parquet data: historical rows survive, new rows are added, re-saving creates
no duplicates. Run from the repository root.
"""
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))  # repo root

from backend.demand_forecasting.data_collector.config import Config
from backend.demand_forecasting.data_collector.models import MandiRecord
from backend.demand_forecasting.data_collector.storage import StorageEngine

REAL_DB = Path("backend/demand_forecasting/data/mandi_data.duckdb")
REAL_PARQUET = Path("backend/demand_forecasting/data/parquet")

tmp = Path(tempfile.mkdtemp(prefix="khetsetu_verify_"))
work_db = tmp / "mandi_data.duckdb"
work_parquet = tmp / "parquet"
shutil.copy2(REAL_DB, work_db)
shutil.copytree(REAL_PARQUET, work_parquet)

config = Config(DUCKDB_PATH=work_db, PARQUET_DIR=work_parquet, DATA_DIR=tmp)
storage = StorageEngine(config)  # migrates the copied old-schema DB

before_db = storage.get_summary_stats()["total_records"]
before_pq = len(storage.read_parquet_dataset())
print(f"After migration:  DuckDB rows={before_db}  Parquet rows={before_pq}")
assert before_db == 18846, "historical DuckDB data must be intact"

# The legacy Parquet export is INCOMPLETE (the old overwrite bug destroyed
# partitions on every re-run: only 3442 of 18846 rows survived). DuckDB is
# the canonical store, so the derived export is simply rebuilt from it.
storage.rebuild_parquet_from_db()
rebuilt_pq = len(storage.read_parquet_dataset())
print(f"After rebuild:    DuckDB rows={before_db}  Parquet rows={rebuilt_pq}")
assert rebuilt_pq == before_db, "rebuild must restore the full dataset"

# Simulate a NEW collection run (a fresh Onion record)
new_rec = MandiRecord(
    arrival_date="2026-08-30", state="Maharashtra", district="Nashik",
    market="Lasalgaon", commodity="Onion", variety="Red", grade="FAQ",
    min_price=1900.0, modal_price=2100.0, max_price=2300.0,
    arrival_quantity=300.0, source="Agmarknet-CEDA",
)
storage.save_records([new_rec], export_parquet=True)
run1 = storage.get_summary_stats()["total_records"]
pq1 = len(storage.read_parquet_dataset())
print(f"After new run:    DuckDB rows={run1}  Parquet rows={pq1}")

# Repeat the SAME run (idempotency check)
storage.save_records([new_rec], export_parquet=True)
run2 = storage.get_summary_stats()["total_records"]
pq2 = len(storage.read_parquet_dataset())
print(f"After re-run:     DuckDB rows={run2}  Parquet rows={pq2}")

# Simulate a SECOND new collection run (another fresh record)
new_rec2 = MandiRecord(
    arrival_date="2026-08-31", state="Maharashtra", district="Nashik",
    market="Lasalgaon", commodity="Onion", variety="Red", grade="FAQ",
    min_price=1950.0, modal_price=2150.0, max_price=2350.0,
    arrival_quantity=280.0, source="Agmarknet-CEDA",
)
storage.save_records([new_rec2], export_parquet=True)
run3 = storage.get_summary_stats()["total_records"]
pq3 = len(storage.read_parquet_dataset())
print(f"After 2nd new run: DuckDB rows={run3}  Parquet rows={pq3}")

assert run1 == pq1 == before_db + 1, "new data must be added"
assert run2 == pq2 == run1, "re-running must not duplicate"
assert run3 == pq3 == before_db + 2, "second run must add without destroying history"

# Verify the full historical range is still queryable
old = storage.query_prices(commodity="Onion", start_date="2023-01-01",
                           end_date="2023-01-31", limit=5)
print(f"Historical query (Jan-2023 Onion) rows: {len(old)}")
assert len(old) > 0, "historical data must remain queryable"

shutil.rmtree(tmp, ignore_errors=True)
print("OK: incremental collection is idempotent and history-preserving on real data copy")
sys.exit(0)
