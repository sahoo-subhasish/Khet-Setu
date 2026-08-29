"""One-off repair: rebuild the derived Parquet export from the canonical DuckDB."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))  # repo root

from backend.demand_forecasting.data_collector.storage import StorageEngine

storage = StorageEngine()
print("DuckDB rows (canonical):", storage.get_summary_stats()["total_records"])
path = storage.rebuild_parquet_from_db()
print("Rebuilt Parquet export at:", path)
print("Rows in rebuilt Parquet dataset:", len(storage.read_parquet_dataset()))
