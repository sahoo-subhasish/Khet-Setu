"""
DuckDB and Parquet storage engine for agricultural market data.
"""

import os
import uuid
import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

import duckdb
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from .config import Config, default_config
from .models import MandiRecord, CollectionResult

logger = logging.getLogger(__name__)


class StorageEngine:
    """Manages persistent storage in DuckDB and Parquet."""

    def __init__(self, config: Optional[Config] = None):
        self.config = config or default_config
        self.db_path = self.config.DUCKDB_PATH
        self.parquet_dir = self.config.PARQUET_DIR
        self._init_db()

    def _get_connection(self) -> duckdb.DuckDBPyConnection:
        return duckdb.connect(str(self.db_path))

    def _init_db(self):
        """Initializes tables and indexes in DuckDB."""
        con = self._get_connection()
        try:
            con.execute("""
                CREATE TABLE IF NOT EXISTS daily_mandi_prices (
                    arrival_date DATE,
                    state VARCHAR,
                    district VARCHAR,
                    market VARCHAR,
                    commodity VARCHAR,
                    variety VARCHAR,
                    grade VARCHAR,
                    min_price DOUBLE,
                    modal_price DOUBLE,
                    max_price DOUBLE,
                    arrival_quantity DOUBLE,
                    price_unit VARCHAR,
                    quantity_unit VARCHAR,
                    source VARCHAR,
                    retrieved_at TIMESTAMP WITH TIME ZONE,
                    PRIMARY KEY (arrival_date, state, district, market, commodity, variety, source)
                );
            """)

            con.execute("""
                CREATE INDEX IF NOT EXISTS idx_mandi_query 
                ON daily_mandi_prices (commodity, state, arrival_date);
            """)

            con.execute("""
                CREATE TABLE IF NOT EXISTS collection_audit_log (
                    job_id VARCHAR PRIMARY KEY,
                    source VARCHAR,
                    filter_commodity VARCHAR,
                    filter_state VARCHAR,
                    start_date VARCHAR,
                    end_date VARCHAR,
                    total_fetched INTEGER,
                    valid_records INTEGER,
                    anomalous_records INTEGER,
                    duration_seconds DOUBLE,
                    status VARCHAR,
                    error_message VARCHAR,
                    created_at TIMESTAMP WITH TIME ZONE
                );
            """)
        finally:
            con.close()

    def save_records(
        self,
        records: List[MandiRecord],
        export_parquet: bool = True,
    ) -> int:
        """
        Saves a list of MandiRecords into DuckDB (with upsert)
        and updates Parquet files.
        """
        if not records:
            return 0

        # Convert records to DataFrame
        data = [r.to_dict() for r in records]
        # Remove raw_metadata from column mapping for DB
        for item in data:
            item.pop("raw_metadata", None)

        df = pd.DataFrame(data)
        # Ensure arrival_date is date type
        df["arrival_date"] = pd.to_datetime(df["arrival_date"]).dt.date
        df["retrieved_at"] = pd.to_datetime(df["retrieved_at"])

        con = self._get_connection()
        try:
            con.register("incoming_records", df)
            con.execute("""
                INSERT OR REPLACE INTO daily_mandi_prices
                SELECT 
                    arrival_date,
                    state,
                    district,
                    market,
                    commodity,
                    variety,
                    grade,
                    min_price,
                    modal_price,
                    max_price,
                    arrival_quantity,
                    price_unit,
                    quantity_unit,
                    source,
                    retrieved_at
                FROM incoming_records;
            """)
            inserted_count = len(df)
            logger.info(f"Successfully upserted {inserted_count} records to DuckDB.")
        finally:
            con.close()

        if export_parquet:
            self.export_to_parquet(df)

        return len(records)

    def log_job(
        self,
        result: CollectionResult,
        commodity: Optional[str] = None,
        state: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ):
        """Records an execution summary into the audit log table."""
        job_id = str(uuid.uuid4())
        con = self._get_connection()
        try:
            sources_str = ", ".join(result.sources_used)
            con.execute("""
                INSERT INTO collection_audit_log VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                )
            """, [
                job_id,
                sources_str,
                commodity,
                state,
                start_date,
                end_date,
                result.total_fetched,
                result.valid_records,
                result.anomalous_records,
                result.duration_seconds,
                result.status,
                result.error_message,
                datetime.now(timezone.utc),
            ])
        finally:
            con.close()

    def export_to_parquet(self, df: Optional[pd.DataFrame] = None) -> Path:
        """
        Exports data from DuckDB or the provided DataFrame to partitioned Parquet files.
        Partitioned by commodity and year for high-performance analytical queries.
        """
        if df is None or df.empty:
            con = self._get_connection()
            try:
                df = con.execute("SELECT * FROM daily_mandi_prices").df()
            finally:
                con.close()

        if df.empty:
            logger.warning("No records to export to Parquet.")
            return self.parquet_dir

        df_copy = df.copy()
        df_copy["year"] = pd.to_datetime(df_copy["arrival_date"]).dt.year

        # Normalize commodity name for partition directory path
        df_copy["commodity_clean"] = df_copy["commodity"].str.replace(
            r"[^\w\-_]", "_", regex=True
        )

        for (commodity, year), group in df_copy.groupby(["commodity_clean", "year"]):
            partition_path = self.parquet_dir / f"commodity={commodity}" / f"year={year}"
            partition_path.mkdir(parents=True, exist_ok=True)
            
            output_file = partition_path / "data.parquet"
            # Write parquet using PyArrow
            save_cols = [c for c in group.columns if c not in ["year", "commodity_clean"]]
            table = pa.Table.from_pandas(group[save_cols], preserve_index=False)
            pq.write_table(table, output_file, compression="SNAPPY")

        logger.info(f"Parquet files successfully partitioned at {self.parquet_dir}")
        return self.parquet_dir

    def get_summary_stats(self) -> Dict[str, Any]:
        """Returns statistics on stored data."""
        con = self._get_connection()
        try:
            total_records = con.execute("SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
            commodities_count = con.execute("SELECT COUNT(DISTINCT commodity) FROM daily_mandi_prices").fetchone()[0]
            states_count = con.execute("SELECT COUNT(DISTINCT state) FROM daily_mandi_prices").fetchone()[0]
            markets_count = con.execute("SELECT COUNT(DISTINCT market) FROM daily_mandi_prices").fetchone()[0]
            date_range = con.execute("SELECT MIN(arrival_date), MAX(arrival_date) FROM daily_mandi_prices").fetchone()
            sources = [row[0] for row in con.execute("SELECT DISTINCT source FROM daily_mandi_prices").fetchall()]
            
            return {
                "total_records": total_records,
                "unique_commodities": commodities_count,
                "unique_states": states_count,
                "unique_markets": markets_count,
                "min_date": str(date_range[0]) if date_range[0] else None,
                "max_date": str(date_range[1]) if date_range[1] else None,
                "sources": sources,
                "duckdb_file": str(self.db_path),
                "parquet_dir": str(self.parquet_dir),
            }
        finally:
            con.close()

    def query_prices(
        self,
        commodity: Optional[str] = None,
        state: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        limit: int = 100,
    ) -> pd.DataFrame:
        """Queries stored mandi prices with optional filters."""
        query = "SELECT * FROM daily_mandi_prices WHERE 1=1"
        params = []

        if commodity:
            query += " AND LOWER(commodity) LIKE LOWER(?)"
            params.append(f"%{commodity}%")
        if state:
            query += " AND LOWER(state) LIKE LOWER(?)"
            params.append(f"%{state}%")
        if start_date:
            query += " AND arrival_date >= ?"
            params.append(start_date)
        if end_date:
            query += " AND arrival_date <= ?"
            params.append(end_date)

        query += " ORDER BY arrival_date DESC, state, market LIMIT ?"
        params.append(limit)

        con = self._get_connection()
        try:
            return con.execute(query, params).df()
        finally:
            con.close()

