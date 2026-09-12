"""
Command-Line Interface for the Khet-Setu Mandi Data Collector.

AGMARKNET-direct is the sole production ingestion source.

The CLI provides:

    fetch       -> AGMARKNET-direct collection
    stats       -> DuckDB/Parquet statistics
    query       -> stored-record query
    coverage    -> stored-series coverage diagnostics
    diagnose    -> forecasting suitability diagnostics
    clean       -> canonicalization/outlier diagnostics
    forecast-* -> forecasting commands
    backfill    -> AGMARKNET-direct historical backfill
"""

from __future__ import annotations

import argparse
import logging

import duckdb
import pandas as pd

from .collector import MandiDataCollector
from .models import CollectionFilter
from .storage import StorageEngine
from .canonical import MandiCanonicalizer
from .diagnostics import TimeSeriesSuitabilityAnalyzer


def setup_logging(
    verbose: bool = False,
):
    level = (
        logging.DEBUG
        if verbose
        else logging.INFO
    )

    logging.basicConfig(
        level=level,
        format=(
            "[%(asctime)s] %(levelname)s "
            "[%(name)s]: %(message)s"
        ),
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# ---------------------------------------------------------------------------
# Fetch
# ---------------------------------------------------------------------------


def cmd_fetch(
    args,
):
    """Collect an explicit series from AGMARKNET-direct."""
    setup_logging(
        args.verbose
    )

    collector = MandiDataCollector()

    filters = CollectionFilter(
        commodity=args.commodity,
        state=args.state,
        district=args.district,
        market=args.market,
        start_date=args.start_date,
        end_date=args.end_date,
        source="agmarknet-direct",
        limit=args.limit,
    )

    print(
        "\n======================================================="
    )
    print(
        " Starting Mandi Data Collection"
    )
    print(
        " Source:      agmarknet-direct"
    )
    print(
        f" Commodity:   {filters.commodity}"
    )
    print(
        f" State:       {filters.state}"
    )
    print(
        f" District:    {filters.district}"
    )
    print(
        f" Market:      {filters.market}"
    )
    print(
        f" Date Range:  "
        f"{filters.start_date} to {filters.end_date}"
    )
    print(
        "=======================================================\n"
    )

    result = collector.collect(
        filters
    )

    print(
        "\n--- Collection Summary ---"
    )
    print(
        f"Status:            {result.status}"
    )
    print(
        f"Total Valid:       {result.valid_records}"
    )
    print(
        f"Price Anomalies:   "
        f"{result.anomalous_records}"
    )
    print(
        "Sources Used:      "
        f"{', '.join(result.sources_used) if result.sources_used else 'None'}"
    )
    print(
        f"Duration:          "
        f"{result.duration_seconds}s"
    )

    if result.error_message:
        print(
            f"Error/Notes:       "
            f"{result.error_message}"
        )

    if result.records:
        df_preview = pd.DataFrame(
            [
                record.to_dict()
                for record in result.records[:10]
            ]
        )

        preview_cols = [
            column
            for column in [
                "arrival_date",
                "state",
                "district",
                "market",
                "commodity",
                "variety",
                "min_price",
                "modal_price",
                "max_price",
                "arrival_quantity",
                "source",
            ]
            if column in df_preview.columns
        ]

        print(
            "\nSample Data (First 10 records):\n"
        )

        print(
            df_preview[
                preview_cols
            ].to_string(
                index=False
            )
        )


# ---------------------------------------------------------------------------
# Statistics
# ---------------------------------------------------------------------------


def cmd_stats(
    args,
):
    """Display DuckDB storage statistics."""
    storage = StorageEngine()

    stats = storage.get_summary_stats()

    print(
        "\n======================================================="
    )
    print(
        " Mandi Data Storage Statistics"
    )
    print(
        "======================================================="
    )
    print(
        f" Total Records:        "
        f"{stats['total_records']:,}"
    )
    print(
        f" Unique Commodities:   "
        f"{stats['unique_commodities']}"
    )
    print(
        f" Unique States:        "
        f"{stats['unique_states']}"
    )
    print(
        f" Unique Mandis/Markets:"
        f"{stats['unique_markets']}"
    )
    print(
        f" Historical Coverage:  "
        f"{stats['min_date']} to {stats['max_date']}"
    )
    print(
        " Registered Sources:   "
        f"{', '.join(stats['sources'])}"
    )
    print(
        f" DuckDB File:          "
        f"{stats['duckdb_file']}"
    )
    print(
        f" Parquet Directory:    "
        f"{stats['parquet_dir']}"
    )
    print(
        "=======================================================\n"
    )


# ---------------------------------------------------------------------------
# Query
# ---------------------------------------------------------------------------


QUERY_DISPLAY_COLS = [
    "arrival_date",
    "commodity",
    "state",
    "district",
    "market",
    "variety",
    "grade",
    "min_price",
    "modal_price",
    "max_price",
    "arrival_quantity",
    "quantity_unit",
    "modal_price_type",
    "source",
]


def format_query_table(
    df: pd.DataFrame,
    columns=None,
) -> str:
    """Render stored records as a readable CLI table."""
    cols = [
        column
        for column in (
            columns
            or QUERY_DISPLAY_COLS
        )
        if column in df.columns
    ]

    return df[
        cols
    ].to_string(
        index=False
    )


def cmd_query(
    args,
):
    """Query stored AGMARKNET-direct data from DuckDB."""
    storage = StorageEngine()

    df = storage.query_prices(
        commodity=args.commodity,
        state=args.state,
        district=args.district,
        market=args.market,
        variety=args.variety,
        grade=args.grade,
        start_date=args.start_date,
        end_date=args.end_date,
        limit=args.limit or 50,
    )

    print(
        f"\nQuery returned {len(df)} records:\n"
    )

    if not df.empty:
        print(
            format_query_table(df)
        )
    else:
        print(
            "No matching records found in database."
        )


# ---------------------------------------------------------------------------
# Coverage
# ---------------------------------------------------------------------------


def cmd_coverage(
    args,
):
    """Report per-series AGMARKNET-direct data coverage."""
    storage = StorageEngine()

    df = storage.get_coverage_stats(
        commodity=args.commodity,
        state=args.state,
        district=args.district,
        market=args.market,
        min_observations=args.min_obs,
        limit=args.limit,
    )

    print(
        "\n======================================================="
    )
    print(
        " Data Coverage Diagnostics"
    )
    print(
        "======================================================="
    )

    print(
        f" Filters: commodity={args.commodity or 'All'}, "
        f"state={args.state or 'All'}, "
        f"district={args.district or 'All'}, "
        f"market={args.market or 'All'}"
    )

    print(
        " Source:   Agmarknet-direct"
    )

    if df.empty:
        print(
            "No series matched the given filters."
        )
        return

    show_cols = [
        "commodity",
        "state",
        "district",
        "market",
        "first_date",
        "last_date",
        "span_days",
        "obs_days",
        "days_missing",
        "pct_days_with_data",
        "n_obs",
        "obs_with_qty",
        "pct_with_qty",
        "modal_reported",
        "modal_missing",
        "modal_imputed",
        "n_varieties",
        "n_grades",
    ]

    show_cols = [
        column
        for column in show_cols
        if column in df.columns
    ]

    print(
        f"\nShowing {len(df)} series:\n"
    )

    print(
        df[
            show_cols
        ].to_string(
            index=False
        )
    )

    print(
        "\nNotes: n_obs counts records; "
        "obs_days counts distinct observation days. "
        "Arrival quantities are from AGMARKNET-direct."
    )


# ---------------------------------------------------------------------------
# Forecasting diagnostics
# ---------------------------------------------------------------------------


def cmd_diagnose(
    args,
):
    """Run time-series forecasting suitability diagnostics."""
    setup_logging(
        args.verbose
    )

    storage = StorageEngine()

    query = (
        "SELECT * "
        "FROM daily_mandi_prices "
        "WHERE source = 'Agmarknet-direct'"
    )

    params = []

    if args.commodity:
        query += (
            " AND LOWER(commodity) LIKE LOWER(?)"
        )
        params.append(
            f"%{args.commodity}%"
        )

    if args.state:
        query += (
            " AND LOWER(state) LIKE LOWER(?)"
        )
        params.append(
            f"%{args.state}%"
        )

    con = duckdb.connect(
        str(storage.db_path)
    )

    try:
        df = con.execute(
            query,
            params,
        ).df()
    finally:
        con.close()

    if df.empty:
        print(
            "No AGMARKNET-direct records found "
            "to diagnose."
        )
        return

    print(
        f"\nRunning Time Series Diagnostics "
        f"on {len(df)} records..."
    )

    reports = (
        TimeSeriesSuitabilityAnalyzer.analyze_dataset(
            df,
            min_observations=args.min_obs,
        )
    )

    md_report = (
        TimeSeriesSuitabilityAnalyzer.generate_markdown_report(
            reports
        )
    )

    print(
        "\n" + md_report + "\n"
    )


# ---------------------------------------------------------------------------
# Cleaning
# ---------------------------------------------------------------------------


def cmd_clean(
    args,
):
    """Run canonicalization/outlier diagnostics."""
    setup_logging(
        args.verbose
    )

    storage = StorageEngine()

    con = duckdb.connect(
        str(storage.db_path)
    )

    try:
        df = con.execute(
            """
            SELECT *
            FROM daily_mandi_prices
            WHERE source = 'Agmarknet-direct'
            """
        ).df()

        if df.empty:
            print(
                "No AGMARKNET-direct records found "
                "to clean."
            )
            return

        print(
            f"Cleaning & standardizing "
            f"{len(df)} records..."
        )

        df_clean = (
            MandiCanonicalizer
            .clean_and_standardize_dataframe(
                df
            )
        )

        con.register(
            "df_clean_temp",
            df_clean,
        )

        con.execute(
            """
            CREATE OR REPLACE TABLE
            daily_mandi_prices_clean AS
            SELECT *
            FROM df_clean_temp
            """
        )

        count_clean = con.execute(
            """
            SELECT COUNT(*)
            FROM daily_mandi_prices_clean
            """
        ).fetchone()[0]

        outliers_count = con.execute(
            """
            SELECT COUNT(*)
            FROM daily_mandi_prices_clean
            WHERE is_price_outlier = TRUE
            """
        ).fetchone()[0]

        print(
            f"Created table "
            f"'daily_mandi_prices_clean' with "
            f"{count_clean} standardized records "
            f"({outliers_count} flagged outliers)."
        )

    finally:
        con.close()


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main():
    parser = argparse.ArgumentParser(
        description=(
            "Khet-Setu Agricultural Mandi "
            "Data Collector"
        )
    )

    subparsers = parser.add_subparsers(
        dest="command",
        help="Available commands",
    )

    # ------------------------------------------------------------------
    # fetch
    # ------------------------------------------------------------------

    p_fetch = subparsers.add_parser(
        "fetch",
        help=(
            "Collect data from AGMARKNET-direct"
        ),
    )

    p_fetch.add_argument(
        "--commodity",
        "-c",
        required=True,
        type=str,
        help="Commodity name",
    )

    p_fetch.add_argument(
        "--state",
        "-s",
        required=True,
        type=str,
        help="State name",
    )

    p_fetch.add_argument(
        "--district",
        "-d",
        required=True,
        type=str,
        help="District name",
    )

    p_fetch.add_argument(
        "--market",
        "-m",
        required=True,
        type=str,
        help="Market/Mandi name",
    )

    p_fetch.add_argument(
        "--start-date",
        required=True,
        type=str,
        help="Start date (YYYY-MM-DD)",
    )

    p_fetch.add_argument(
        "--end-date",
        required=True,
        type=str,
        help="End date (YYYY-MM-DD)",
    )

    p_fetch.add_argument(
        "--limit",
        type=int,
        help="Maximum records to fetch",
    )

    p_fetch.add_argument(
        "--verbose",
        "-v",
        action="store_true",
        help="Verbose logging",
    )

    p_fetch.set_defaults(
        func=cmd_fetch
    )

    # ------------------------------------------------------------------
    # stats
    # ------------------------------------------------------------------

    subparsers.add_parser(
        "stats",
        help="Display DuckDB database statistics",
    )

    # ------------------------------------------------------------------
    # query
    # ------------------------------------------------------------------

    p_query = subparsers.add_parser(
        "query",
        help="Query stored AGMARKNET-direct data",
    )

    p_query.add_argument(
        "--commodity",
        "-c",
        type=str,
    )

    p_query.add_argument(
        "--state",
        "-s",
        type=str,
    )

    p_query.add_argument(
        "--district",
        "-d",
        type=str,
    )

    p_query.add_argument(
        "--market",
        "-m",
        type=str,
    )

    p_query.add_argument(
        "--variety",
        type=str,
    )

    p_query.add_argument(
        "--grade",
        "-g",
        type=str,
    )

    p_query.add_argument(
        "--start-date",
        type=str,
    )

    p_query.add_argument(
        "--end-date",
        type=str,
    )

    p_query.add_argument(
        "--limit",
        "-l",
        type=int,
        default=50,
    )

    p_query.set_defaults(
        func=cmd_query
    )

    # ------------------------------------------------------------------
    # coverage
    # ------------------------------------------------------------------

    p_cov = subparsers.add_parser(
        "coverage",
        help=(
            "Per-series AGMARKNET-direct "
            "coverage diagnostics"
        ),
    )

    p_cov.add_argument(
        "--commodity",
        "-c",
        type=str,
    )

    p_cov.add_argument(
        "--state",
        "-s",
        type=str,
    )

    p_cov.add_argument(
        "--district",
        "-d",
        type=str,
    )

    p_cov.add_argument(
        "--market",
        "-m",
        type=str,
    )

    p_cov.add_argument(
        "--min-obs",
        type=int,
        default=1,
    )

    p_cov.add_argument(
        "--limit",
        "-l",
        type=int,
        default=30,
    )

    p_cov.set_defaults(
        func=cmd_coverage
    )

    # ------------------------------------------------------------------
    # diagnose
    # ------------------------------------------------------------------

    p_diag = subparsers.add_parser(
        "diagnose",
        help=(
            "Run time-series suitability "
            "diagnostics"
        ),
    )

    p_diag.add_argument(
        "--commodity",
        "-c",
        type=str,
    )

    p_diag.add_argument(
        "--state",
        "-s",
        type=str,
    )

    p_diag.add_argument(
        "--min-obs",
        type=int,
        default=5,
    )

    p_diag.add_argument(
        "--verbose",
        "-v",
        action="store_true",
    )

    p_diag.set_defaults(
        func=cmd_diagnose
    )

    # ------------------------------------------------------------------
    # clean
    # ------------------------------------------------------------------

    p_clean = subparsers.add_parser(
        "clean",
        help=(
            "Canonicalize and diagnose "
            "AGMARKNET-direct data"
        ),
    )

    p_clean.add_argument(
        "--verbose",
        "-v",
        action="store_true",
    )

    p_clean.set_defaults(
        func=cmd_clean
    )

    # ------------------------------------------------------------------
    # forecasting
    # ------------------------------------------------------------------

    from forecasting.cli_forecast import (
        register_forecast_commands,
    )

    register_forecast_commands(
        subparsers
    )

    # ------------------------------------------------------------------
    # backfill
    # ------------------------------------------------------------------

    from data_collector.backfill import (
        register_backfill_commands,
    )

    register_backfill_commands(
        subparsers
    )

    # ------------------------------------------------------------------
    # parse and dispatch
    # ------------------------------------------------------------------

    args = parser.parse_args()

    if args.command == "fetch":
        cmd_fetch(args)

    elif args.command == "stats":
        cmd_stats(args)

    elif args.command == "query":
        cmd_query(args)

    elif args.command == "coverage":
        cmd_coverage(args)

    elif args.command == "diagnose":
        cmd_diagnose(args)

    elif args.command == "clean":
        cmd_clean(args)

    elif args.command and args.command.startswith("backfill"):
        from data_collector.backfill import (
            handle_backfill_command,
        )

        handle_backfill_command(args)

    elif args.command and args.command.startswith("forecast-"):
        from forecasting import cli_forecast as fc

        handler = {
            "forecast-build": fc.cmd_forecast_build,
            "forecast-inspect": fc.cmd_forecast_inspect,
            "forecast-baseline": fc.cmd_forecast_baseline,
            "forecast-benchmarks": fc.cmd_forecast_benchmarks,
            "forecast-sparsity": fc.cmd_forecast_sparsity,
            "forecast-train": fc.cmd_forecast_train,
            "forecast-predict": fc.cmd_forecast_predict,
            "forecast-walk-forward": fc.cmd_forecast_walk_forward,
            "forecast-calibrate": fc.cmd_forecast_calibrate,
        }.get(args.command)

        if handler is None:
            parser.error(
                f"Unknown forecasting command: {args.command}"
            )

        handler(args)

    else:
        parser.print_help()


if __name__ == "__main__":
    main()