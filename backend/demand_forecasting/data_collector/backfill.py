"""
Resumable historical backfill for the Khet-Setu mandi data pipeline.

Wraps the existing Data.gov.in / CEDA clients without rewriting them and adds:

* chunked date-range requests (configurable chunk size per source)
* resume behavior: chunks that already have data in DuckDB are skipped
* per-chunk failure recording (nothing is silently lost)
* progress accounting and a final verification report

Design notes
------------
* Source separation: every chunk is fetched with a single `source` and stored
  with its own `source` value. Data.gov.in and CEDA observations for the same
  market/date are NEVER merged -- both rows coexist and downstream consumers
  pick one source explicitly (see forecasting.dataset).
* Arrivals are SUPPLY, not demand. Nothing in this module interprets them.
* DuckDB canonical tables are only written via the existing
  StorageEngine.save_records upsert path, so existing data is preserved.
"""

import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple

import duckdb
import pandas as pd

logger = logging.getLogger(__name__)

# Conservative defaults; both are CLI-configurable.
DEFAULT_CHUNK_DAYS = {"ceda": 15, "datagov": 3}
DEFAULT_PACING_SECONDS = {"ceda": 5.0, "datagov": 1.5}


def generate_date_chunks(
    start_date: str,
    end_date: str,
    chunk_days: int = 30,
) -> List[Tuple[str, str]]:
    """
    Split [start_date, end_date] into inclusive (chunk_start, chunk_end)
    ISO-date pairs of at most `chunk_days` days each. Pure and deterministic.
    """
    if chunk_days < 1:
        raise ValueError("chunk_days must be >= 1")
    s = datetime.strptime(start_date, "%Y-%m-%d")
    e = datetime.strptime(end_date, "%Y-%m-%d")
    if s > e:
        raise ValueError("start_date must be <= end_date")
    chunks: List[Tuple[str, str]] = []
    curr = s
    while curr <= e:
        nxt = min(curr + timedelta(days=chunk_days - 1), e)
        chunks.append((curr.strftime("%Y-%m-%d"), nxt.strftime("%Y-%m-%d")))
        curr = nxt + timedelta(days=1)
    return chunks


def _query_existing_counts(
    db_path: str,
    source: str,
    commodity: str,
    state: str,
    chunks: List[Tuple[str, str]],
    market: Optional[str] = None,
) -> Dict[Tuple[str, str], int]:
    """Count already-stored records per (chunk_start, chunk_end) for resume."""
    con = duckdb.connect(db_path, read_only=True)
    try:
        tables = {
            r[0] for r in con.execute(
                "SELECT table_name FROM duckdb_tables()").fetchall()
        }
        if "daily_mandi_prices" not in tables:
            return {c: 0 for c in chunks}
        counts: Dict[Tuple[str, str], int] = {}
        for cs, ce in chunks:
            sql = """
                SELECT COUNT(*) FROM daily_mandi_prices
                WHERE source = ?
                  AND lower(commodity) = lower(?)
                  AND lower(state) = lower(?)
                  AND arrival_date BETWEEN ? AND ?
            """
            params = [source, commodity, state, cs, ce]
            if market:
                sql += " AND lower(market) = lower(?)"
                params.append(market)
            counts[(cs, ce)] = con.execute(sql, params).fetchone()[0]
        return counts
    finally:
        con.close()


# ---------------------------------------------------------------------------
# Persistent chunk-completion status
# ---------------------------------------------------------------------------
# Minimal status table `backfill_chunks` lives in the same DuckDB file. A
# chunk is marked complete ONLY after its fetch+save succeeded, so resume
# never mistakes a partially-populated chunk for a finished one. district and
# market are part of the key (empty string when unspecified) so a
# district-specific backfill never inherits another district's completion.
# This does NOT touch the canonical daily_mandi_prices table.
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
        PRIMARY KEY (source, commodity, state, district, market,
                     chunk_start, chunk_end)
    )
"""


def _scope_key(source: str, commodity: str, state: str,
               district: Optional[str], market: Optional[str],
               cs: str, ce: str) -> Tuple[str, ...]:
    """Normalized primary-key tuple for a chunk completion record."""
    return (source.lower(), commodity.lower(), state.lower(),
            (district or "").lower(), (market or "").lower(), cs, ce)


def _ensure_chunk_table(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(_CHUNK_TABLE_SQL)


def _is_chunk_complete(
    con: duckdb.DuckDBPyConnection,
    source: str, commodity: str, state: str,
    district: Optional[str], market: Optional[str],
    cs: str, ce: str,
) -> bool:
    key = _scope_key(source, commodity, state, district, market, cs, ce)
    row = con.execute(
        """
        SELECT 1 FROM backfill_chunks
        WHERE source = ? AND commodity = ? AND state = ?
          AND district = ? AND market = ?
          AND chunk_start = ? AND chunk_end = ?
        """,
        list(key),
    ).fetchone()
    return row is not None


def _mark_chunk_complete(
    con: duckdb.DuckDBPyConnection,
    source: str, commodity: str, state: str,
    district: Optional[str], market: Optional[str],
    cs: str, ce: str,
) -> None:
    key = _scope_key(source, commodity, state, district, market, cs, ce)
    # delete-then-insert makes --force re-runs idempotent
    con.execute(
        """
        DELETE FROM backfill_chunks
        WHERE source = ? AND commodity = ? AND state = ?
          AND district = ? AND market = ?
          AND chunk_start = ? AND chunk_end = ?
        """,
        list(key),
    )
    con.execute(
        """
        INSERT INTO backfill_chunks
            (source, commodity, state, district, market, chunk_start, chunk_end)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        list(key),
    )


@dataclass
class BackfillStats:
    """Progress/accounting accumulator for a backfill run.

    Note on duplicates: `duplicates_skipped` is an ESTIMATE, not an exact
    count. The storage layer upserts rows, and its return value is the number
    of records passed in, not the number of newly inserted rows. We therefore
    estimate duplicates as ``fetched - (records_after - records_before)``;
    rows that were *updated* (same natural key, changed values) make this an
    upper-bound estimate. The database's dedup behavior is unchanged.
    """
    records_before: int = 0
    records_after: int = 0
    records_fetched: int = 0
    records_saved: int = 0
    duplicates_skipped: int = 0
    chunks_total: int = 0
    chunks_done: int = 0
    chunks_skipped: int = 0
    chunks_failed: int = 0
    failures: List[Dict[str, str]] = field(default_factory=list)

    def summary(self) -> str:
        lines = [
            "--- Backfill Summary ---",
            f"chunks:            {self.chunks_total} total, "
            f"{self.chunks_done} done, {self.chunks_skipped} skipped "
            f"(resume), {self.chunks_failed} failed",
            f"records fetched:   {self.records_fetched}",
            f"records saved:     {self.records_saved}",
            f"records before:    {self.records_before}",
            f"records after:     {self.records_after}",
            f"duplicates (est.): {self.duplicates_skipped}",
            f"failures:          {len(self.failures)}",
        ]
        for f in self.failures:
            lines.append(
                f"  FAIL {f['chunk_start']}..{f['chunk_end']} "
                f"[{f['source']}] : {f['error']}"
            )
        return "\n".join(lines)


def rank_candidate_markets(
    db_path: str,
    commodity: str,
    state: str,
    min_obs: int = 5,
    source: Optional[str] = None,
) -> pd.DataFrame:
    """
    Rank crop/state markets as backfill candidates using the data we ALREADY have.

    Scoring uses multiple dimensions, not continuity alone:
      n_obs, date span, observation density, max gap,
      source count. Returns one row per (district, market, source).
    """
    con = duckdb.connect(db_path, read_only=True)
    try:
        sql = """
            SELECT lower(district) AS district, lower(market) AS market,
                   lower(source) AS source,
                   COUNT(*) AS n_obs,
                   MIN(arrival_date) AS first_date, MAX(arrival_date) AS last_date,
                   SUM(CASE WHEN modal_price IS NOT NULL THEN 1 ELSE 0 END)
                     AS with_modal,
                   SUM(CASE WHEN arrival_quantity IS NOT NULL THEN 1 ELSE 0 END)
                     AS with_arrivals
            FROM daily_mandi_prices
            WHERE lower(commodity) = lower(?)
              AND lower(state) = lower(?)
        """
        params: list = [commodity, state]
        if source:
            sql += " AND lower(source) = lower(?)"
            params.append(source)
        sql += " GROUP BY 1, 2, 3"
        df = con.execute(sql, params).fetchdf()
    finally:
        con.close()
    if df.empty:
        return df
    df = df[df["n_obs"] >= min_obs].copy()
    if df.empty:
        return df

    df["first_date"] = pd.to_datetime(df["first_date"]).dt.date
    df["last_date"] = pd.to_datetime(df["last_date"]).dt.date
    df["span_days"] = [
        (a - b).days + 1 for a, b in zip(df["last_date"], df["first_date"])
    ]
    df["density_pct"] = (df["n_obs"] / df["span_days"].clip(lower=1) * 100).round(1)
    df["modal_coverage_pct"] = (df["with_modal"] / df["n_obs"] * 100).round(1)
    df["arrival_coverage_pct"] = (df["with_arrivals"] / df["n_obs"] * 100).round(1)

    # max gap between consecutive observation dates per series
    max_gaps = []
    con = duckdb.connect(db_path, read_only=True)
    try:
        for row in df.itertuples(index=False):
            rows = con.execute(
                """
                SELECT DISTINCT arrival_date FROM daily_mandi_prices
                WHERE lower(commodity)=lower(?) AND lower(state)=lower(?)
                  AND lower(district)=lower(?) AND lower(market)=lower(?)
                  AND lower(source)=lower(?)
                ORDER BY arrival_date
                """,
                [commodity, state, row.district, row.market, row.source],
            ).fetchall()
            dates = [r[0] for r in rows]
            diffs = [(b - a).days for a, b in zip(dates, dates[1:])]
            max_gaps.append(max(diffs) if diffs else 1)
    finally:
        con.close()
    df["max_gap_days"] = max_gaps
    df["score"] = (
        df["n_obs"].rank(pct=True) * 0.35
        + df["density_pct"].rank(pct=True) * 0.25
        + df["span_days"].rank(pct=True) * 0.20
        + (1.0 / df["max_gap_days"].clip(lower=1)).rank(pct=True) * 0.20
    ).round(3)
    return df.sort_values("score", ascending=False).reset_index(drop=True)



def _make_collector():
    """Factory hook so tests can substitute a fake collector (no live APIs)."""
    from .collector import MandiDataCollector
    return MandiDataCollector()


def run_backfill(
    source: str,
    commodity: str,
    state: str,
    start_date: str,
    end_date: str,
    district: Optional[str] = None,
    market: Optional[str] = None,
    db_path: str = "data/mandi_data.duckdb",
    chunk_days: Optional[int] = None,
    pacing_seconds: Optional[float] = None,
    force: bool = False,
    max_retries_per_chunk: int = 2,
) -> BackfillStats:
    """
    Resumable bulk historical backfill.

    * Splits [start_date, end_date] into per-source-sized chunks.
    * Resume uses a persistent `backfill_chunks` completion table: a chunk is
      skipped only if it was previously completed (fetch+save succeeded) for
      this exact (source, commodity, state, district, market) scope. Chunks
      that merely contain some rows are always re-fetched, so partially
      populated chunks are never wrongly skipped; re-fetching is duplicate-
      safe because storage upserts.
    * On chunk failure, retries up to `max_retries_per_chunk` times (the
      clients' own retry/backoff still applies), then records the failure
      and continues with the next chunk. Failed chunks are NOT marked
      complete, so the next run retries them.
    * Persists via the existing StorageEngine.save_records upsert path, so
      pre-existing rows are preserved and duplicates collapse.
    """
    source = source.lower()
    if source not in DEFAULT_CHUNK_DAYS:
        raise ValueError(f"source must be one of {sorted(DEFAULT_CHUNK_DAYS)}")

    chunk_days = chunk_days or DEFAULT_CHUNK_DAYS[source]
    pacing = (pacing_seconds if pacing_seconds is not None
              else DEFAULT_PACING_SECONDS[source])
    chunks = generate_date_chunks(start_date, end_date, chunk_days)
    stats = BackfillStats(chunks_total=len(chunks))

    con = duckdb.connect(db_path)
    try:
        stats.records_before = con.execute(
            "SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
    except duckdb.CatalogException:
        pass
    _ensure_chunk_table(con)

    from .models import CollectionFilter
    collector = _make_collector()

    try:
        for i, (cs, ce) in enumerate(chunks, 1):
            if not force and _is_chunk_complete(
                    con, source, commodity, state, district, market, cs, ce):
                stats.chunks_skipped += 1
                logger.info(f"[{i}/{len(chunks)}] skip {cs}..{ce} "
                            "(completed in a previous run)")
                continue

            filt = CollectionFilter(
                commodity=commodity, state=state, district=district,
                market=market, start_date=cs, end_date=ce,
                source="ceda" if source == "ceda" else "datagov",
            )
            ok, err = False, None
            for attempt in range(1, max_retries_per_chunk + 1):
                try:
                    client = (collector.ceda_client if source == "ceda"
                              else collector.datagov_client)
                    records, _anoms = client.fetch_records(filt)
                    stats.records_fetched += len(records)
                    if records:
                        collector.storage.save_records(records,
                                                       export_parquet=False)
                        stats.records_saved += len(records)
                    ok = True
                    break
                except Exception as exc:  # transient API failures
                    err = str(exc)
                    logger.warning(f"[{i}/{len(chunks)}] {cs}..{ce} "
                                   f"attempt {attempt} failed: {err}")
                    if attempt < max_retries_per_chunk:
                        time.sleep(min(30.0, pacing * attempt * 4))
            if ok:
                stats.chunks_done += 1
                _mark_chunk_complete(
                    con, source, commodity, state, district, market, cs, ce)
            else:
                stats.chunks_failed += 1
                stats.failures.append({"chunk_start": cs, "chunk_end": ce,
                                       "source": source,
                                       "error": err or "unknown"})
            logger.info(f"[{i}/{len(chunks)}] {cs}..{ce} "
                        f"{'ok' if ok else 'FAILED'} (pace {pacing}s)")
            time.sleep(pacing)
    finally:
        try:
            stats.records_after = con.execute(
                "SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
        finally:
            con.close()

    # duplicates are ESTIMATED: fetched minus net row growth. Updates to
    # existing rows (upserts with changed values) make this an upper bound.
    stats.duplicates_skipped = max(
        0, stats.records_fetched - (stats.records_after - stats.records_before))
    return stats



def verify_backfill(db_path: str, commodity: str, state: str) -> str:
    """Post-backfill coverage verification incl. 2026 data.gov.in integrity."""
    con = duckdb.connect(db_path, read_only=True)
    try:
        total = con.execute("SELECT COUNT(*) FROM daily_mandi_prices").fetchone()[0]
        per_src = con.execute(
            """
            SELECT lower(source) AS source, COUNT(*) AS n,
                   MIN(arrival_date) AS first_d, MAX(arrival_date) AS last_d
            FROM daily_mandi_prices GROUP BY 1 ORDER BY 1
            """).fetchdf()
        series = con.execute(
            """
            SELECT lower(district) AS district, lower(market) AS market,
                   lower(source) AS source, COUNT(*) AS n_obs,
                   MIN(arrival_date) AS first_d, MAX(arrival_date) AS last_d,
                   SUM(CASE WHEN arrival_quantity IS NOT NULL THEN 1 ELSE 0 END)
                     AS with_arrivals
            FROM daily_mandi_prices
            WHERE lower(commodity)=lower(?) AND lower(state)=lower(?)
            GROUP BY 1,2,3 ORDER BY n_obs DESC
            """, [commodity, state]).fetchdf()
        y2026 = con.execute(
            """
            SELECT COUNT(*) FROM daily_mandi_prices
            WHERE source ILIKE '%data.gov%' AND arrival_date >= '2026-01-01'
            """).fetchone()[0]
    finally:
        con.close()
    lines = ["--- Backfill Verification ---",
             f"total records in DB: {total}",
             f"2026 data.gov.in records intact: {y2026}",
             "", "per source:", per_src.to_string(index=False),
             "", f"per market ({commodity}/{state}):",
             series.to_string(index=False)]
    return "\n".join(lines)


def register_backfill_commands(subparsers):
    """Attach backfill-* subcommands to the collector CLI parser."""
    p = subparsers.add_parser(
        "backfill", help="Resumable bulk historical backfill (datagov or ceda)")
    p.add_argument("--source", type=str, required=True, choices=["datagov", "ceda"])
    p.add_argument("--commodity", "-c", type=str, required=True)
    p.add_argument("--state", "-s", type=str, required=True)
    p.add_argument("--district", "-d", type=str, default=None)
    p.add_argument("--market", "-m", type=str, default=None)
    p.add_argument("--start-date", type=str, required=True)
    p.add_argument("--end-date", type=str, required=True)
    p.add_argument("--db", type=str, default="data/mandi_data.duckdb")
    p.add_argument("--chunk-days", type=int, default=None,
                   help="Override per-source chunk size (ceda=15, datagov=3)")
    p.add_argument("--pacing", type=float, default=None,
                   help="Seconds between chunk requests (ceda=5.0, datagov=1.5)")
    p.add_argument("--retries", type=int, default=2,
                   help="Extra retries per failing chunk")
    p.add_argument("--force", action="store_true",
                   help="Re-fetch chunks that already have stored data")
    p.add_argument("--verbose", "-v", action="store_true")

    p_rank = subparsers.add_parser(
        "backfill-candidates",
        help="Rank crop/state markets as backfill candidates by coverage")
    p_rank.add_argument("--commodity", "-c", type=str, required=True)
    p_rank.add_argument("--state", "-s", type=str, required=True)
    p_rank.add_argument("--source", type=str, default=None)
    p_rank.add_argument("--min-obs", type=int, default=5)
    p_rank.add_argument("--db", type=str, default="data/mandi_data.duckdb")
    p_rank.add_argument("--limit", "-l", type=int, default=15)

    p_ver = subparsers.add_parser(
        "backfill-verify",
        help="Verify coverage + 2026 data.gov.in integrity after backfill")
    p_ver.add_argument("--commodity", "-c", type=str, required=True)
    p_ver.add_argument("--state", "-s", type=str, required=True)
    p_ver.add_argument("--db", type=str, default="data/mandi_data.duckdb")


def handle_backfill_command(args) -> None:
    import logging as _logging
    _logging.basicConfig(
        level=_logging.DEBUG if getattr(args, "verbose", False) else _logging.INFO,
        format="[%(asctime)s] %(levelname)s: %(message)s", datefmt="%H:%M:%S")
    if args.command == "backfill":
        stats = run_backfill(
            source=args.source, commodity=args.commodity, state=args.state,
            start_date=args.start_date, end_date=args.end_date,
            district=args.district, market=args.market, db_path=args.db,
            chunk_days=args.chunk_days, pacing_seconds=args.pacing,
            force=args.force, max_retries_per_chunk=args.retries)
        print("\n" + stats.summary())
    elif args.command == "backfill-candidates":
        df = rank_candidate_markets(
            args.db, args.commodity, args.state,
            min_obs=args.min_obs, source=args.source)
        if df.empty:
            print("No stored data for this crop/state yet.")
            return
        cols = ["district", "market", "source", "n_obs", "first_date",
                "last_date", "span_days", "density_pct", "max_gap_days",
                "modal_coverage_pct", "arrival_coverage_pct", "score"]
        print(df[cols].head(args.limit).to_string(index=False))
    elif args.command == "backfill-verify":
        print(verify_backfill(args.db, args.commodity, args.state))

