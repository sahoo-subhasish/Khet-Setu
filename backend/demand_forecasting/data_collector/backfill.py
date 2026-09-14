"""
Resumable historical backfill for the Khet-Setu mandi data pipeline.

AGMARKNET-direct is the sole production ingestion source.

Backfill behavior:

    requested date range
          ↓
    calendar-month requests
          ↓
    AGMARKNET-direct monthly API
          ↓
    exact requested-date trimming
          ↓
    canonical StorageEngine upsert
          ↓
    DuckDB

Properties:
    * Monthly requests because AGMARKNET-direct is month-oriented.
    * Resume support through the `backfill_chunks` table.
    * Per-chunk failure recording.
    * Safe retries.
    * AGMARKNET-direct is the sole backfill source.
    * AGMARKNET-direct is the sole ingestion source.
"""

from __future__ import annotations

import logging
import time
from calendar import monthrange
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import duckdb
import pandas as pd

from .agmarknet_catalog import AgmarknetCatalog
from .agmarknet_incremental import (
    fetch_month_daily,
    records_from_daily,
)
from .client_agmarknet import AgmarknetClient
from .config import Config
from .storage import StorageEngine


logger = logging.getLogger(__name__)

DIRECT_SOURCE = "agmarknet-direct"
DEFAULT_PACING_SECONDS = 0.0


# ---------------------------------------------------------------------------
# Calendar-month request windows
# ---------------------------------------------------------------------------


def generate_month_chunks(
    start_date: str,
    end_date: str,
) -> List[Tuple[str, str]]:
    """Return calendar-month windows covering an inclusive date range."""
    start = datetime.strptime(
        start_date,
        "%Y-%m-%d",
    ).date()

    end = datetime.strptime(
        end_date,
        "%Y-%m-%d",
    ).date()

    if start > end:
        raise ValueError(
            "start_date must be <= end_date"
        )

    chunks: List[Tuple[str, str]] = []

    year = start.year
    month = start.month

    while (year, month) <= (end.year, end.month):
        first = datetime(
            year,
            month,
            1,
        ).date()

        last = datetime(
            year,
            month,
            monthrange(year, month)[1],
        ).date()

        chunks.append(
            (
                first.strftime("%Y-%m-%d"),
                last.strftime("%Y-%m-%d"),
            )
        )

        if month == 12:
            year += 1
            month = 1
        else:
            month += 1

    return chunks


# ---------------------------------------------------------------------------
# Backfill completion state
# ---------------------------------------------------------------------------


_CHUNK_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS backfill_chunks (
    source VARCHAR NOT NULL,
    commodity VARCHAR NOT NULL,
    state VARCHAR NOT NULL,
    district VARCHAR NOT NULL,
    market VARCHAR NOT NULL,
    chunk_start VARCHAR NOT NULL,
    chunk_end VARCHAR NOT NULL,
    completed_at TIMESTAMP DEFAULT current_timestamp,
    PRIMARY KEY (
        source,
        commodity,
        state,
        district,
        market,
        chunk_start,
        chunk_end
    )
)
"""


def _scope_key(
    commodity: str,
    state: str,
    district: Optional[str],
    market: Optional[str],
    chunk_start: str,
    chunk_end: str,
) -> Tuple[str, ...]:
    """Canonical key for one AGMARKNET-direct completion record."""
    return (
        DIRECT_SOURCE,
        commodity.lower(),
        state.lower(),
        (district or "").lower(),
        (market or "").lower(),
        chunk_start,
        chunk_end,
    )


def _ensure_chunk_table(
    con: duckdb.DuckDBPyConnection,
) -> None:
    con.execute(
        _CHUNK_TABLE_SQL
    )


def _is_chunk_complete(
    con: duckdb.DuckDBPyConnection,
    commodity: str,
    state: str,
    district: Optional[str],
    market: Optional[str],
    chunk_start: str,
    chunk_end: str,
) -> bool:
    key = _scope_key(
        commodity,
        state,
        district,
        market,
        chunk_start,
        chunk_end,
    )

    row = con.execute(
        """
        SELECT 1
        FROM backfill_chunks
        WHERE source = ?
          AND commodity = ?
          AND state = ?
          AND district = ?
          AND market = ?
          AND chunk_start = ?
          AND chunk_end = ?
        """,
        list(key),
    ).fetchone()

    return row is not None


def _mark_chunk_complete(
    con: duckdb.DuckDBPyConnection,
    commodity: str,
    state: str,
    district: Optional[str],
    market: Optional[str],
    chunk_start: str,
    chunk_end: str,
) -> None:
    key = _scope_key(
        commodity,
        state,
        district,
        market,
        chunk_start,
        chunk_end,
    )

    con.execute(
        """
        DELETE FROM backfill_chunks
        WHERE source = ?
          AND commodity = ?
          AND state = ?
          AND district = ?
          AND market = ?
          AND chunk_start = ?
          AND chunk_end = ?
        """,
        list(key),
    )

    con.execute(
        """
        INSERT INTO backfill_chunks (
            source,
            commodity,
            state,
            district,
            market,
            chunk_start,
            chunk_end
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        list(key),
    )


# ---------------------------------------------------------------------------
# Statistics
# ---------------------------------------------------------------------------


@dataclass
class BackfillStats:
    """Progress and accounting information for one backfill run."""

    records_before: int = 0
    records_after: int = 0
    records_fetched: int = 0
    records_saved: int = 0
    duplicates_skipped: int = 0

    chunks_total: int = 0
    chunks_done: int = 0
    chunks_skipped: int = 0
    chunks_failed: int = 0

    failures: List[Dict[str, str]] = field(
        default_factory=list
    )

    def summary(self) -> str:
        lines = [
            "--- Backfill Summary ---",
            (
                f"chunks:            {self.chunks_total} total, "
                f"{self.chunks_done} done, "
                f"{self.chunks_skipped} skipped (resume), "
                f"{self.chunks_failed} failed"
            ),
            f"records fetched:   {self.records_fetched}",
            f"records saved:     {self.records_saved}",
            f"records before:    {self.records_before}",
            f"records after:     {self.records_after}",
            f"duplicates (est.): {self.duplicates_skipped}",
            f"failures:          {len(self.failures)}",
        ]

        for failure in self.failures:
            lines.append(
                f"  FAIL {failure['chunk_start']}.."
                f"{failure['chunk_end']} : "
                f"{failure['error']}"
            )

        return "\n".join(lines)


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------


def _config_for_db(
    db_path: str,
) -> Config:
    """Build a Config whose canonical DuckDB path is exactly db_path."""
    db = Path(
        db_path
    ).resolve()

    return Config(
        DATA_DIR=db.parent,
        DUCKDB_PATH=db,
        PARQUET_DIR=db.parent / "parquet",
    )


# ---------------------------------------------------------------------------
# AGMARKNET-direct backfill
# ---------------------------------------------------------------------------


def run_backfill(
    commodity: str,
    state: str,
    district: str,
    market: str,
    start_date: str,
    end_date: str,
    db_path: str = "data/mandi_data.duckdb",
    pacing_seconds: float = DEFAULT_PACING_SECONDS,
    force: bool = False,
    max_retries_per_chunk: int = 2,
) -> BackfillStats:
    """Resumable historical backfill using AGMARKNET-direct only."""

    if not commodity:
        raise ValueError(
            "commodity is required."
        )

    if not state:
        raise ValueError(
            "state is required."
        )

    if not district:
        raise ValueError(
            "AGMARKNET-direct backfill requires district."
        )

    if not market:
        raise ValueError(
            "AGMARKNET-direct backfill requires market."
        )

    if pacing_seconds < 0:
        raise ValueError(
            "pacing_seconds must be >= 0."
        )

    if max_retries_per_chunk < 1:
        raise ValueError(
            "max_retries_per_chunk must be >= 1."
        )

    chunks = generate_month_chunks(
        start_date,
        end_date,
    )

    stats = BackfillStats(
        chunks_total=len(chunks)
    )

    config = _config_for_db(
        db_path
    )

    storage = StorageEngine(
        config
    )

    catalog = AgmarknetCatalog()

    scope = catalog.resolve_scope(
        commodity=commodity,
        state=state,
        district=district,
        market=market,
    )

    client = AgmarknetClient()

    con = duckdb.connect(
        str(config.DUCKDB_PATH)
    )

    try:
        try:
            stats.records_before = int(
                con.execute(
                    """
                    SELECT COUNT(*)
                    FROM daily_mandi_prices
                    """
                ).fetchone()[0]
            )
        except duckdb.CatalogException:
            stats.records_before = 0

        _ensure_chunk_table(
            con
        )

        for index, (
            month_start,
            month_end,
        ) in enumerate(
            chunks,
            start=1,
        ):
            request_start = max(
                month_start,
                start_date,
            )

            request_end = min(
                month_end,
                end_date,
            )

            if (
                not force
                and _is_chunk_complete(
                    con,
                    commodity,
                    state,
                    district,
                    market,
                    request_start,
                    request_end,
                )
            ):
                stats.chunks_skipped += 1

                logger.info(
                    "[%d/%d] skip %s..%s "
                    "(completed previously)",
                    index,
                    len(chunks),
                    request_start,
                    request_end,
                )

                continue

            success = False
            last_error: Optional[str] = None

            for attempt in range(
                1,
                max_retries_per_chunk + 1,
            ):
                try:
                    year = int(
                        month_start[:4]
                    )

                    month = int(
                        month_start[5:7]
                    )

                    month_result = (
                        fetch_month_daily(
                            year=year,
                            month=month,
                            scope=scope,
                            client=client,
                        )
                    )

                    daily = month_result[
                        "daily"
                    ]

                    if not daily.empty:
                        dates = pd.to_datetime(
                            daily[
                                "arrival_date"
                            ]
                        )

                        daily = daily.loc[
                            (
                                dates
                                >= pd.Timestamp(
                                    start_date
                                )
                            )
                            & (
                                dates
                                <= pd.Timestamp(
                                    end_date
                                )
                            )
                        ].copy()

                    records = records_from_daily(
                        daily
                    )

                    stats.records_fetched += len(
                        records
                    )

                    if records:
                        storage.save_records(
                            records,
                            export_parquet=False,
                        )

                        stats.records_saved += len(
                            records
                        )

                    _mark_chunk_complete(
                        con,
                        commodity,
                        state,
                        district,
                        market,
                        request_start,
                        request_end,
                    )

                    stats.chunks_done += 1
                    success = True

                    break

                except Exception as exc:
                    last_error = str(
                        exc
                    )

                    logger.warning(
                        "[%d/%d] AGMARKNET-direct "
                        "%s..%s attempt %d failed: %s",
                        index,
                        len(chunks),
                        request_start,
                        request_end,
                        attempt,
                        last_error,
                    )

                    if (
                        attempt
                        < max_retries_per_chunk
                    ):
                        time.sleep(
                            min(
                                30.0,
                                max(
                                    0.0,
                                    pacing_seconds,
                                )
                                * attempt
                                * 4,
                            )
                        )

            if not success:
                stats.chunks_failed += 1

                stats.failures.append(
                    {
                        "chunk_start": request_start,
                        "chunk_end": request_end,
                        "error": (
                            last_error
                            or "unknown error"
                        ),
                    }
                )

            logger.info(
                "[%d/%d] %s..%s %s",
                index,
                len(chunks),
                request_start,
                request_end,
                (
                    "ok"
                    if success
                    else "FAILED"
                ),
            )

            if pacing_seconds:
                time.sleep(
                    pacing_seconds
                )

    finally:
        try:
            stats.records_after = int(
                con.execute(
                    """
                    SELECT COUNT(*)
                    FROM daily_mandi_prices
                    """
                ).fetchone()[0]
            )
        except duckdb.CatalogException:
            stats.records_after = (
                stats.records_before
            )

        con.close()

    stats.duplicates_skipped = max(
        0,
        stats.records_fetched
        - (
            stats.records_after
            - stats.records_before
        ),
    )

    return stats


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def register_backfill_commands(
    subparsers,
) -> None:
    """Register the AGMARKNET-direct backfill command."""
    parser = subparsers.add_parser(
        "backfill",
        help="Resumable AGMARKNET-direct historical backfill",
    )

    parser.add_argument(
        "--commodity",
        "-c",
        type=str,
        required=True,
    )

    parser.add_argument(
        "--state",
        "-s",
        type=str,
        required=True,
    )

    parser.add_argument(
        "--district",
        "-d",
        type=str,
        required=True,
    )

    parser.add_argument(
        "--market",
        "-m",
        type=str,
        required=True,
    )

    parser.add_argument(
        "--start-date",
        type=str,
        required=True,
    )

    parser.add_argument(
        "--end-date",
        type=str,
        required=True,
    )

    parser.add_argument(
        "--db",
        type=str,
        default="data/mandi_data.duckdb",
    )

    parser.add_argument(
        "--pacing",
        type=float,
        default=DEFAULT_PACING_SECONDS,
        help=(
            "Seconds between monthly AGMARKNET requests. "
            "Default: 0.0."
        ),
    )

    parser.add_argument(
        "--retries",
        type=int,
        default=2,
        help="Total attempts per failed month. Default: 2.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help=(
            "Re-fetch months already marked complete."
        ),
    )

    parser.add_argument(
        "--verbose",
        "-v",
        action="store_true",
    )


def handle_backfill_command(
    args,
) -> None:
    """Execute the AGMARKNET-direct backfill CLI command."""
    logging.basicConfig(
        level=(
            logging.DEBUG
            if getattr(
                args,
                "verbose",
                False,
            )
            else logging.INFO
        ),
        format="[%(asctime)s] %(levelname)s: %(message)s",
        datefmt="%H:%M:%S",
    )

    if args.command != "backfill":
        raise ValueError(
            f"Unsupported backfill command: {args.command!r}"
        )

    stats = run_backfill(
        commodity=args.commodity,
        state=args.state,
        district=args.district,
        market=args.market,
        start_date=args.start_date,
        end_date=args.end_date,
        db_path=args.db,
        pacing_seconds=args.pacing,
        force=args.force,
        max_retries_per_chunk=args.retries,
    )

    print(
        "\n" + stats.summary()
    )