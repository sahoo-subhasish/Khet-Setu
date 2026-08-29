"""
Command-Line Interface for the Mandi Data Collector.
"""

import sys
import argparse
import logging
import pandas as pd
import duckdb

from .config import Config, default_config
from .models import CollectionFilter
from .collector import MandiDataCollector
from .storage import StorageEngine
from .canonical import MandiCanonicalizer
from .diagnostics import TimeSeriesSuitabilityAnalyzer


def setup_logging(verbose: bool = False):
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="[%(asctime)s] %(levelname)s [%(name)s]: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def cmd_fetch(args):
    """Executes a custom data collection run."""
    setup_logging(args.verbose)
    collector = MandiDataCollector()

    filters = CollectionFilter(
        commodity=args.commodity,
        state=args.state,
        district=args.district,
        market=args.market,
        start_date=args.start_date,
        end_date=args.end_date,
        source=args.source,
        limit=args.limit,
    )

    print(f"\n=======================================================")
    print(f" Starting Mandi Data Collection")
    print(f" Source:      {filters.source}")
    print(f" Commodity:   {filters.commodity or 'All'}")
    print(f" State:       {filters.state or 'All'}")
    print(f" Date Range:  {filters.start_date or 'Default'} to {filters.end_date or 'Default'}")
    print(f"=======================================================\n")

    result = collector.collect(filters)

    print(f"\n--- Collection Summary ---")
    print(f"Status:            {result.status}")
    print(f"Total Valid:       {result.valid_records}")
    print(f"Price Anomalies:   {result.anomalous_records}")
    print(f"Sources Used:      {', '.join(result.sources_used) if result.sources_used else 'None'}")
    print(f"Duration:          {result.duration_seconds}s")
    if result.error_message:
        print(f"Error/Notes:       {result.error_message}")

    if result.records:
        df_preview = pd.DataFrame([r.to_dict() for r in result.records[:10]])
        preview_cols = [
            c for c in ["arrival_date", "state", "market", "commodity", "variety", "min_price", "modal_price", "max_price", "arrival_quantity", "source"]
            if c in df_preview.columns
        ]
        print(f"\nSample Data (First 10 records):\n")
        print(df_preview[preview_cols].to_string(index=False))


def cmd_fetch_latest(args):
    """Fetches the latest / most recent available mandi data."""
    setup_logging(args.verbose)
    collector = MandiDataCollector()

    print(f"\nFetching latest live market data from data.gov.in...")
    if args.commodity:
        print(f"Target Commodity: {args.commodity}")
    if args.state:
        print(f"Target State:     {args.state}")

    result = collector.collect_latest(
        commodity=args.commodity,
        state=args.state,
        limit=args.limit or 500,
    )

    print(f"\n--- Latest Data Ingest Summary ---")
    print(f"Records Fetched:   {result.valid_records}")
    print(f"Duration:          {result.duration_seconds}s")
    print(f"DuckDB Location:   {collector.storage.db_path}")
    print(f"Parquet Partition: {collector.storage.parquet_dir}")

    if result.records:
        df = pd.DataFrame([r.to_dict() for r in result.records[:15]])
        cols = [c for c in ["arrival_date", "state", "district", "market", "commodity", "variety", "min_price", "modal_price", "max_price", "source"] if c in df.columns]
        print(f"\nLatest Ingested Records Preview:\n")
        print(df[cols].to_string(index=False))


def cmd_stats(args):
    """Displays DuckDB storage statistics."""
    storage = StorageEngine()
    stats = storage.get_summary_stats()

    print(f"\n=======================================================")
    print(f" Mandi Data Storage Statistics (DuckDB & Parquet)")
    print(f"=======================================================")
    print(f" Total Records:        {stats['total_records']:,}")
    print(f" Unique Commodities:   {stats['unique_commodities']}")
    print(f" Unique States:        {stats['unique_states']}")
    print(f" Unique Mandis/Markets:{stats['unique_markets']}")
    print(f" Historical Coverage:  {stats['min_date']} to {stats['max_date']}")
    print(f" Registered Sources:   {', '.join(stats['sources'])}")
    print(f" DuckDB File:          {stats['duckdb_file']}")
    print(f" Parquet Directory:    {stats['parquet_dir']}")
    print(f"=======================================================\n")


def cmd_query(args):
    """Queries stored data directly from DuckDB."""
    storage = StorageEngine()
    df = storage.query_prices(
        commodity=args.commodity,
        state=args.state,
        start_date=args.start_date,
        end_date=args.end_date,
        limit=args.limit or 50,
    )

    print(f"\nQuery returned {len(df)} records:\n")
    if not df.empty:
        cols = [c for c in ["arrival_date", "state", "district", "market", "commodity", "variety", "min_price", "modal_price", "max_price", "arrival_quantity", "source"] if c in df.columns]
        print(df[cols].to_string(index=False))
    else:
        print("No matching records found in database.")


def cmd_diagnose(args):
    """Runs Time Series Forecasting Suitability Diagnostics across stored data."""
    setup_logging(args.verbose)
    storage = StorageEngine()

    query = "SELECT * FROM daily_mandi_prices WHERE 1=1"
    params = []
    if args.commodity:
        query += " AND LOWER(commodity) LIKE LOWER(?)"
        params.append(f"%{args.commodity}%")
    if args.state:
        query += " AND LOWER(state) LIKE LOWER(?)"
        params.append(f"%{args.state}%")

    con = duckdb.connect(str(storage.db_path))
    try:
        df = con.execute(query, params).df()
    finally:
        con.close()

    if df.empty:
        print("No matching records found in database to diagnose.")
        return

    print(f"\nRunning Time Series Diagnostics on {len(df)} records...")
    reports = TimeSeriesSuitabilityAnalyzer.analyze_dataset(df, min_observations=args.min_obs)
    
    md_report = TimeSeriesSuitabilityAnalyzer.generate_markdown_report(reports)
    print("\n" + md_report + "\n")


def cmd_clean(args):
    """Runs canonicalization & outlier detection, creating daily_mandi_prices_clean table."""
    setup_logging(args.verbose)
    storage = StorageEngine()
    con = duckdb.connect(str(storage.db_path))
    try:
        df = con.execute("SELECT * FROM daily_mandi_prices").df()
        if df.empty:
            print("No records found in daily_mandi_prices to clean.")
            return

        print(f"Cleaning & standardizing {len(df)} records...")
        df_clean = MandiCanonicalizer.clean_and_standardize_dataframe(df)

        con.register("df_clean_temp", df_clean)
        con.execute("CREATE OR REPLACE TABLE daily_mandi_prices_clean AS SELECT * FROM df_clean_temp;")
        count_clean = con.execute("SELECT COUNT(*) FROM daily_mandi_prices_clean").fetchone()[0]
        outliers_count = con.execute("SELECT COUNT(*) FROM daily_mandi_prices_clean WHERE is_price_outlier = TRUE").fetchone()[0]
        print(f"Created table 'daily_mandi_prices_clean' with {count_clean} standardized records ({outliers_count} flagged outliers).")
    finally:
        con.close()


def main():
    parser = argparse.ArgumentParser(
        description="Khet-Setu Indian Agricultural Mandi Data Collector & Diagnostic System"
    )
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # fetch command
    p_fetch = subparsers.add_parser("fetch", help="Collect data with custom filters")
    p_fetch.add_argument("--commodity", "-c", type=str, help="Commodity name (e.g. Onion, Wheat, Tomato)")
    p_fetch.add_argument("--state", "-s", type=str, help="State name (e.g. Maharashtra, Punjab)")
    p_fetch.add_argument("--district", "-d", type=str, help="District name")
    p_fetch.add_argument("--market", "-m", type=str, help="Market/Mandi name")
    p_fetch.add_argument("--start-date", type=str, help="Start date (YYYY-MM-DD)")
    p_fetch.add_argument("--end-date", type=str, help="End date (YYYY-MM-DD)")
    p_fetch.add_argument("--source", type=str, choices=["ceda", "datagov", "all", "auto"], default="auto", help="Data source")
    p_fetch.add_argument("--limit", type=int, help="Maximum records to fetch")
    p_fetch.add_argument("--verbose", "-v", action="store_true", help="Verbose debug logging")

    # fetch-latest command
    p_latest = subparsers.add_parser("fetch-latest", help="Fetch most recent live data across India")
    p_latest.add_argument("--commodity", "-c", type=str, help="Commodity filter")
    p_latest.add_argument("--state", "-s", type=str, help="State filter")
    p_latest.add_argument("--limit", "-l", type=int, default=500, help="Record limit")
    p_latest.add_argument("--verbose", "-v", action="store_true", help="Verbose debug logging")

    # stats command
    subparsers.add_parser("stats", help="Display DuckDB database statistics")

    # query command
    p_query = subparsers.add_parser("query", help="Query stored prices from DuckDB")
    p_query.add_argument("--commodity", "-c", type=str, help="Commodity filter")
    p_query.add_argument("--state", "-s", type=str, help="State filter")
    p_query.add_argument("--start-date", type=str, help="Start date (YYYY-MM-DD)")
    p_query.add_argument("--end-date", type=str, help="End date (YYYY-MM-DD)")
    p_query.add_argument("--limit", "-l", type=int, default=50, help="Display limit")

    # diagnose command
    p_diag = subparsers.add_parser("diagnose", help="Run Time Series Suitability Diagnostics")
    p_diag.add_argument("--commodity", "-c", type=str, help="Commodity filter")
    p_diag.add_argument("--state", "-s", type=str, help="State filter")
    p_diag.add_argument("--min-obs", type=int, default=5, help="Minimum observations per market")
    p_diag.add_argument("--verbose", "-v", action="store_true", help="Verbose debug logging")

    # clean command
    p_clean = subparsers.add_parser("clean", help="Standardize and clean stored records in DuckDB")
    p_clean.add_argument("--verbose", "-v", action="store_true", help="Verbose debug logging")

    args = parser.parse_args()

    if args.command == "fetch":
        cmd_fetch(args)
    elif args.command == "fetch-latest":
        cmd_fetch_latest(args)
    elif args.command == "stats":
        cmd_stats(args)
    elif args.command == "query":
        cmd_query(args)
    elif args.command == "diagnose":
        cmd_diagnose(args)
    elif args.command == "clean":
        cmd_clean(args)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
