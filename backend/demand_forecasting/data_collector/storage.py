"""
DuckDB and Parquet storage engine for agricultural market data.

STORAGE RESPONSIBILITIES (deliberate split -- never two sources of truth):

- **DuckDB** (`daily_mandi_prices`) is the CANONICAL, queryable local
  database. Ingestion, upserts, deduplication, provenance (source,
  retrieved_at, modal_price_type, raw_* original spellings) and the CLI query
  commands all operate here.
- **Parquet** (`data/parquet/`, partitioned `commodity={c}/year={y}`) is a
  DERIVED analytical/export/archive format. It is written incrementally from
  newly collected records and can always be regenerated from DuckDB with
  `rebuild_parquet_from_db()`. Never treat the Parquet export as authoritative.

PRIMARY KEY / IDENTITY REASONING
--------------------------------
A. Identity of a raw source observation: the full raw attribute tuple plus
   retrieval time. Raw observations are not stored 1:1; they are parsed and
   canonicalized first (validator.py), and the original spellings are kept in
   the `raw_*` columns so provenance/debugging survives.
B. Identity of a canonical market-price observation: one row per
   (arrival_date, state, district, market, commodity, variety, grade, source).

   - `grade` is part of the identity: a market can legitimately report
     multiple grades (e.g. FAQ and Local) for the same commodity/variety/day.
     The previous key omitted it, so one grade silently overwrote the other.
   - Canonicalization happens BEFORE storage, so spelling variants
     ("orissa"/"Odisha") collapse onto one identity; the raw spelling is kept
     on the `raw_*` columns of the surviving (most recent) row.
"""

import os
import uuid
import shutil
import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any, Tuple

import duckdb
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from .config import Config, default_config
from .models import MandiRecord, CollectionResult

logger = logging.getLogger(__name__)

# Canonical identity of a market-price observation (see module docstring).
PRIMARY_KEY_COLUMNS: Tuple[str, ...] = (
    "arrival_date", "state", "district", "market",
    "commodity", "variety", "grade", "source",
)

_CREATE_PRICES_SQL = """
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
        modal_price_type VARCHAR DEFAULT 'reported',
        state_raw VARCHAR,
        district_raw VARCHAR,
        market_raw VARCHAR,
        commodity_raw VARCHAR,
        variety_raw VARCHAR,
        PRIMARY KEY (arrival_date, state, district, market, commodity, variety, grade, source)
    );
"""


class StorageEngine:
    """
    Manages persistent storage in DuckDB (canonical) and Parquet (derived
    analytical export).
    """

    def __init__(self, config: Optional[Config] = None):
        self.config = config or default_config
        self.db_path = self.config.DUCKDB_PATH
        self.parquet_dir = self.config.PARQUET_DIR
        self._init_db()

    def _get_connection(self) -> duckdb.DuckDBPyConnection:
        return duckdb.connect(str(self.db_path))

    def _init_db(self):
        """Initializes tables/indexes and migrates older schemas in place."""
        con = self._get_connection()
        try:
            table_exists = con.execute(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'daily_mandi_prices'"
            ).fetchone()[0] > 0
            if table_exists:
                self._migrate_daily_mandi_prices(con)
            con.execute(_CREATE_PRICES_SQL)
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

    # (target_column, source_expression) pairs for schema migration. The
    # source expression is used both for the SELECT and the dedupe PARTITION BY.
    _MIGRATION_COLUMNS: Tuple[Tuple[str, str], ...] = (
        ("arrival_date", "arrival_date"),
        ("state", "state"),
        ("district", "district"),
        ("market", "market"),
        ("commodity", "commodity"),
        ("variety", "variety"),
        ("grade", "COALESCE(grade, 'FAQ')"),
        ("min_price", "min_price"),
        ("modal_price", "modal_price"),
        ("max_price", "max_price"),
        ("arrival_quantity", "arrival_quantity"),
        ("price_unit", "price_unit"),
        ("quantity_unit", "quantity_unit"),
        ("source", "source"),
        ("retrieved_at", "retrieved_at"),
        ("modal_price_type", "COALESCE(modal_price_type, 'reported')"),
        ("state_raw", "state_raw"),
        ("district_raw", "district_raw"),
        ("market_raw", "market_raw"),
        ("commodity_raw", "commodity_raw"),
        ("variety_raw", "variety_raw"),
    )
    _MIGRATION_DEFAULTS: Dict[str, str] = {
        "modal_price_type": "'reported'",
        "state_raw": "CAST(NULL AS VARCHAR)",
        "district_raw": "CAST(NULL AS VARCHAR)",
        "market_raw": "CAST(NULL AS VARCHAR)",
        "commodity_raw": "CAST(NULL AS VARCHAR)",
        "variety_raw": "CAST(NULL AS VARCHAR)",
        "grade": "'FAQ'",
    }

    def _migrate_daily_mandi_prices(self, con: "duckdb.DuckDBPyConnection"):
        """
        Smallest-safe in-place schema migration.

        - If the existing table's primary key lacks `grade` (pre-grade
          schema), rebuild the table with the new key. ALL rows are preserved;
          only rows that become exact duplicate identities after adding
          `grade` are collapsed, keeping the most recently retrieved row.
          Legacy rows get modal_price_type='reported' (the old pipeline could
          not distinguish reported from imputed values) and NULL raw_* provenance.
        - Otherwise, only add columns that are missing, keeping every
          existing row untouched.
        """
        info = con.execute("PRAGMA table_info('daily_mandi_prices')").fetchall()
        existing_cols = {row[1] for row in info}
        pk_cols = {row[1] for row in info if row[5]}
        pk_needs_rebuild = "grade" not in pk_cols
        missing_cols = [c for c, _ in self._MIGRATION_COLUMNS if c not in existing_cols]

        if not pk_needs_rebuild and not missing_cols:
            return

        if pk_needs_rebuild:
            logger.info(
                "Migrating daily_mandi_prices primary key to include 'grade'. "
                "Existing rows are preserved; exact duplicate identities are "
                "collapsed keeping the most recent retrieval."
            )
            select_parts = []
            for target, expr in self._MIGRATION_COLUMNS:
                base = expr.split("(")[0]
                if base in existing_cols:
                    select_parts.append(f"{expr} AS {target}")
                else:
                    select_parts.append(
                        f"{self._MIGRATION_DEFAULTS.get(target, 'CAST(NULL AS VARCHAR)')} AS {target}"
                    )
            partition_parts = [expr for _, expr in self._MIGRATION_COLUMNS]
            con.execute("BEGIN TRANSACTION")
            try:
                con.execute("DROP TABLE IF EXISTS daily_mandi_prices__migrated")
                con.execute(
                    _CREATE_PRICES_SQL
                    .replace("daily_mandi_prices", "daily_mandi_prices__migrated", 1)
                    .replace("IF NOT EXISTS ", "")
                )
                con.execute(f"""
                    INSERT INTO daily_mandi_prices__migrated
                    SELECT {', '.join(select_parts)}
                    FROM daily_mandi_prices
                    QUALIFY row_number() OVER (
                        PARTITION BY {', '.join(partition_parts)}
                        ORDER BY retrieved_at DESC NULLS LAST
                    ) = 1;
                """)
                con.execute("DROP TABLE daily_mandi_prices")
                con.execute("ALTER TABLE daily_mandi_prices__migrated RENAME TO daily_mandi_prices")
                con.execute("COMMIT")
            except Exception:
                con.execute("ROLLBACK")
                raise
            logger.info("Primary key migration complete; all historical rows preserved.")
            return

        # PK already contains grade -> just add missing columns.
        for col in missing_cols:
            default = self._MIGRATION_DEFAULTS.get(col, "")
            suffix = (
                f" DEFAULT {default}"
                if default and not default.startswith("CAST(NULL")
                else ""
            )
            con.execute(f"ALTER TABLE daily_mandi_prices ADD COLUMN {col} VARCHAR{suffix}")
        if "modal_price_type" in missing_cols:
            con.execute(
                "UPDATE daily_mandi_prices SET modal_price_type = 'reported' "
                "WHERE modal_price_type IS NULL"
            )
        logger.info(f"Added missing columns to daily_mandi_prices: {missing_cols}")

    def count_existing_records(
        self,
        records: List[MandiRecord],
    ) -> int:
        """Count incoming canonical identities already present in DuckDB.

        Uses the same primary-key identity as save_records(). Duplicate
        identities inside the incoming batch are counted only once.
        """
        if not records:
            return 0

        rows = [
            {
                column: getattr(record, column)
                for column in PRIMARY_KEY_COLUMNS
            }
            for record in records
        ]

        df = pd.DataFrame(rows).drop_duplicates(
            subset=list(PRIMARY_KEY_COLUMNS)
        )

        df["arrival_date"] = pd.to_datetime(
            df["arrival_date"]
        ).dt.date

        con = self._get_connection()

        try:
            con.register(
                "incoming_identity_keys",
                df,
            )

            conditions = " AND ".join(
                f"existing.{column} = incoming.{column}"
                for column in PRIMARY_KEY_COLUMNS
            )

            row = con.execute(
                f"""
                SELECT COUNT(*)
                FROM incoming_identity_keys AS incoming
                INNER JOIN daily_mandi_prices AS existing
                    ON {conditions}
                """
            ).fetchone()

        finally:
            con.close()

        return int(row[0]) if row else 0

    def save_records(
        self,
        records: List[MandiRecord],
        export_parquet: bool = True,
    ) -> int:
        """
        Saves a list of MandiRecords into DuckDB (with upsert on the canonical
        identity key) and updates the derived Parquet export.

        DEDUPLICATE stage of the pipeline: records sharing the canonical
        identity (arrival_date, state, district, market, commodity, variety,
        grade, source) collapse into one row, keeping the most recently
        retrieved version -- both within the incoming batch and against
        already-stored history (via INSERT OR REPLACE).
        """
        if not records:
            return 0

        # Convert records to DataFrame
        data = [r.to_dict() for r in records]
        # raw_metadata is in-memory debugging info only; explicit raw_* columns
        # carry the persisted provenance.
        for item in data:
            item.pop("raw_metadata", None)

        df = pd.DataFrame(data)
        # Backfill columns for any record dicts produced before the schema
        # extension (defensive; MandiRecord always emits them today).
        if "modal_price_type" not in df.columns:
            df["modal_price_type"] = "reported"
        for raw_col in ("state_raw", "district_raw", "market_raw", "commodity_raw", "variety_raw"):
            if raw_col not in df.columns:
                df[raw_col] = None
        # Ensure arrival_date is date type
        df["arrival_date"] = pd.to_datetime(df["arrival_date"]).dt.date
        df["retrieved_at"] = pd.to_datetime(df["retrieved_at"])

        # Within-batch dedupe on the canonical identity (latest retrieval wins;
        # stable sort keeps later-in-batch rows on retrieved_at ties)
        before = len(df)
        df = (
            df.sort_values("retrieved_at", kind="mergesort")
            .drop_duplicates(subset=list(PRIMARY_KEY_COLUMNS), keep="last")
        )
        if len(df) < before:
            logger.info(f"Dropped {before - len(df)} duplicate record(s) within batch.")

        insert_cols = [
            "arrival_date", "state", "district", "market", "commodity", "variety",
            "grade", "min_price", "modal_price", "max_price", "arrival_quantity",
            "price_unit", "quantity_unit", "source", "retrieved_at",
            "modal_price_type", "state_raw", "district_raw", "market_raw",
            "commodity_raw", "variety_raw",
        ]

        con = self._get_connection()
        try:
            con.register("incoming_records", df[insert_cols])
            con.execute(f"""
                INSERT OR REPLACE INTO daily_mandi_prices
                SELECT {', '.join(insert_cols)}
                FROM incoming_records;
            """)
            logger.info(f"Successfully upserted {len(df)} records to DuckDB.")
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

    # ------------------------------------------------------------------
    # Parquet export (DERIVED, analytical/archive format -- see module docstring)
    # ------------------------------------------------------------------

    def _normalize_parquet_frame(self, df: pd.DataFrame) -> pd.DataFrame:
        """Normalizes dtypes/columns so new and existing partition data can be merged."""
        out = df.copy()
        out["arrival_date"] = pd.to_datetime(out["arrival_date"]).dt.date
        if "retrieved_at" in out.columns:
            out["retrieved_at"] = pd.to_datetime(out["retrieved_at"])
        else:
            out["retrieved_at"] = pd.NaT
        # Legacy partitions predate these columns; backfill sensible defaults.
        if "grade" not in out.columns:
            out["grade"] = "FAQ"
        if "modal_price_type" not in out.columns:
            out["modal_price_type"] = "reported"
        for raw_col in ("state_raw", "district_raw", "market_raw", "commodity_raw", "variety_raw"):
            if raw_col not in out.columns:
                out[raw_col] = None
        return out

    def export_to_parquet(self, df: Optional[pd.DataFrame] = None) -> Path:
        """
        Incrementally exports records to partitioned Parquet files
        (`commodity={c}/year={y}/data.parquet`, Snappy compressed).

        INCREMENTAL DESIGN (fixes the historical data-loss bug): only the
        partitions touched by `df` are rewritten. For each such partition the
        existing file is read, merged with the new rows, deduplicated on the
        canonical identity key (keeping the most recent retrieval), and written
        atomically (temp file + os.replace). Untouched partitions are never
        rewritten, so history is preserved and the cost stays proportional to
        the NEW data rather than the whole dataset.

        Passing `df=None` re-exports the full canonical DuckDB table.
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
        df_copy["commodity_clean"] = df_copy["commodity"].astype(str).str.replace(
            r"[^\w\-_]", "_", regex=True
        )

        for (commodity, year), group in df_copy.groupby(["commodity_clean", "year"]):
            self._export_partition(commodity, year, group)

        logger.info(f"Parquet files successfully partitioned at {self.parquet_dir}")
        return self.parquet_dir

    def _export_partition(self, commodity: str, year: int, group: pd.DataFrame):
        """Merges `group` into a single Parquet partition file atomically."""
        partition_path = self.parquet_dir / f"commodity={commodity}" / f"year={year}"
        partition_path.mkdir(parents=True, exist_ok=True)

        output_file = partition_path / "data.parquet"
        save_cols = [c for c in group.columns if c not in ("year", "commodity_clean")]
        new_rows = self._normalize_parquet_frame(group[save_cols])

        merged = new_rows
        if output_file.exists():
            existing_rows = pd.DataFrame()
            try:
                existing_rows = pq.read_table(output_file).to_pandas()
            except Exception as e:
                # A corrupt/unreadable partition file is replaced by the merged
                # write below; the canonical DuckDB store remains intact.
                logger.warning(
                    f"Could not read existing Parquet partition {output_file} ({e}); "
                    "it will be rewritten from the incoming data."
                )
            if not existing_rows.empty:
                existing_rows = self._normalize_parquet_frame(existing_rows)
                merged = pd.concat([existing_rows, new_rows], ignore_index=True)
                before = len(merged)
                # Stable sort: on identical retrieved_at, the newly fetched row
                # (appended last) wins the tie.
                merged = (
                    merged.sort_values("retrieved_at", kind="mergesort")
                    .drop_duplicates(subset=list(PRIMARY_KEY_COLUMNS), keep="last")
                )
                if len(merged) < before:
                    logger.info(
                        f"Parquet partition {partition_path}: merged "
                        f"{before - len(merged)} duplicate row(s)."
                    )
                # Preserve the existing column order, then any new columns.
                ordered = [c for c in existing_rows.columns if c in merged.columns]
                ordered += [c for c in merged.columns if c not in ordered]
                merged = merged[ordered]

        # Atomic write: temp file then os.replace, so a crash mid-write can
        # never leave a truncated partition behind.
        tmp_file = output_file.with_name(f"{output_file.name}.tmp{os.getpid()}")
        table = pa.Table.from_pandas(merged, preserve_index=False)
        pq.write_table(table, tmp_file, compression="SNAPPY")
        os.replace(tmp_file, output_file)

    def rebuild_parquet_from_db(self) -> Path:
        """
        Full rebuild of the derived Parquet export from the canonical DuckDB
        database. Existing `commodity=*` partition directories are cleared
        first so stale partitions (e.g. commodities renamed by
        canonicalization) cannot leave duplicated rows behind. The DuckDB
        database itself is never modified.
        """
        for partition_dir in self.parquet_dir.glob("commodity=*"):
            shutil.rmtree(partition_dir, ignore_errors=True)
        return self.export_to_parquet(df=None)

    def read_parquet_dataset(self) -> pd.DataFrame:
        """Reads the full derived Parquet dataset (all partitions) into a DataFrame."""
        files = sorted(self.parquet_dir.glob("commodity=*/year=*/data.parquet"))
        if not files:
            return pd.DataFrame()
        frames = [pq.read_table(f).to_pandas() for f in files]
        return pd.concat(frames, ignore_index=True)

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

    @staticmethod
    def _source_match_pattern(
        source: Optional[str],
    ) -> str:
        """Return the canonical AGMARKNET-direct SQL LIKE pattern."""
        value = str(
            source or ""
        ).strip().lower()

        if value in {
            "",
            "agmarknet",
            "agmarknet-direct",
        }:
            return "%Agmarknet-direct%"

        raise ValueError(
            f"Unsupported source: {source!r}"
        )
    def query_prices(
        self,
        commodity: Optional[str] = None,
        state: Optional[str] = None,
        district: Optional[str] = None,
        market: Optional[str] = None,
        variety: Optional[str] = None,
        grade: Optional[str] = None,
        source: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        limit: int = 100,
    ) -> pd.DataFrame:
        """
        Queries stored mandi prices with optional filters.

        Text filters (commodity/state/district/market/variety/grade)
        match case-insensitively as substring (LIKE %..%). The optional
        source filter accepts only 'agmarknet-direct' (or 'agmarknet').
        Date filters compare against `arrival_date` (YYYY-MM-DD).
        """
        query = "SELECT * FROM daily_mandi_prices WHERE 1=1"
        params: list = []

        for col, value in (
            ("commodity", commodity),
            ("state", state),
            ("district", district),
            ("market", market),
            ("variety", variety),
            ("grade", grade),
            ("source", source),
        ):
            if value:
                if col == "source":
                    pattern = self._source_match_pattern(
                        value
                    )
                    query += (
                        " AND LOWER(source) LIKE LOWER(?)"
                    )
                    params.append(pattern)
                else:
                    query += (
                        f" AND LOWER({col}) LIKE LOWER(?)"
                    )
                    params.append(
                        f"%{value}%"
                    )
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

    def get_coverage_stats(
        self,
        commodity: Optional[str] = None,
        state: Optional[str] = None,
        district: Optional[str] = None,
        market: Optional[str] = None,
        source: Optional[str] = None,
        min_observations: int = 1,
        limit: int = 50,
    ) -> pd.DataFrame:
        """
        Per-series data-coverage diagnostics (series = commodity+state+district+
        market as stored canonically), to judge forecasting suitability:

        - first_date / last_date : observed date span
        - span_days              : inclusive calendar days between first and last
        - obs_days               : distinct arrival_dates having observations
        - days_missing           : span_days - obs_days
        - pct_days_with_data     : obs_days / span_days
        - n_obs                  : number of stored records (varieties/grades
                                   make this >= obs_days)
        - obs_with_qty / pct_with_qty : records carrying arrival_quantity
        - modal_reported / modal_missing / modal_imputed : modal price provenance
        - n_varieties / n_grades : distinct values per series
        - sources                : comma-joined source list for the series

        Commodity/state/district/market filters use case-insensitive substring
        matching. The optional source filter accepts only AGMARKNET-direct.
        Series with fewer than `min_observations` records are excluded.
        """
        where = "WHERE 1=1"
        params: list = []
        for col, value in (
            ("commodity", commodity),
            ("state", state),
            ("district", district),
            ("market", market),
            ("source", source),
        ):
            if value:
                if col == "source":
                    pattern = self._source_match_pattern(
                        value
                    )
                    where += (
                        " AND LOWER(source) LIKE LOWER(?)"
                    )
                    params.append(pattern)
                else:
                    where += (
                        f" AND LOWER({col}) LIKE LOWER(?)"
                    )
                    params.append(
                        f"%{value}%"
                    )

        query = f"""
            SELECT
                commodity, state, district, market,
                CAST(MIN(arrival_date) AS VARCHAR)         AS first_date,
                CAST(MAX(arrival_date) AS VARCHAR)         AS last_date,
                DATE_DIFF('day', MIN(arrival_date), MAX(arrival_date)) + 1 AS span_days,
                COUNT(DISTINCT arrival_date)               AS obs_days,
                COUNT(*)                                   AS n_obs,
                COUNT(arrival_quantity)                    AS obs_with_qty,
                SUM(CASE WHEN modal_price_type = 'reported' OR
                          (modal_price_type IS NULL AND modal_price IS NOT NULL)
                     THEN 1 ELSE 0 END)                    AS modal_reported,
                SUM(CASE WHEN modal_price_type = 'missing' THEN 1 ELSE 0 END)
                                                           AS modal_missing,
                SUM(CASE WHEN modal_price_type = 'imputed' THEN 1 ELSE 0 END)
                                                           AS modal_imputed,
                COUNT(DISTINCT variety)                    AS n_varieties,
                COUNT(DISTINCT grade)                      AS n_grades,
                CAST(GROUP_CONCAT(DISTINCT source) AS VARCHAR) AS sources
            FROM daily_mandi_prices
            {where}
            GROUP BY commodity, state, district, market
            HAVING COUNT(*) >= ?
        """
        params.append(min_observations)

        con = self._get_connection()
        try:
            df = con.execute(query, params).df()
        finally:
            con.close()

        if df.empty:
            return df

        df["days_missing"] = df["span_days"] - df["obs_days"]
        df["pct_days_with_data"] = (
            100.0 * df["obs_days"] / df["span_days"]
        ).round(1)
        df["pct_with_qty"] = (
            100.0 * df["obs_with_qty"] / df["n_obs"]
        ).round(1)

        df = df.sort_values(
            ["pct_days_with_data", "n_obs"], ascending=[False, False]
        ).reset_index(drop=True)
        return df.head(limit)


