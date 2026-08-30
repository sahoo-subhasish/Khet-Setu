"""CLI commands for the forecasting sub-package.

Adds four commands to the existing collector CLI (wired in data_collector/cli.py):
  forecast-build      : build the forecasting feature dataset for one series
  forecast-inspect    : inspect a built feature dataset
  forecast-baseline   : run baseline evaluation for one series
  forecast-benchmarks : rank series by data continuity / readiness
"""

import logging
import pandas as pd

from .series import SeriesKey, SeriesConfig
from .dataset import build_dataset, GapConfig, daily_vs_weekly_summary, format_sparsity_report
from .features import add_features
from .evaluation import temporal_split, walk_forward_evaluate
from .readiness import assess_series, rank_benchmark_series


def setup_logging(verbose: bool = False):
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="[%(asctime)s] %(levelname)s [%(name)s]: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def _make_config(args) -> SeriesConfig:
    return SeriesConfig(
        key=SeriesKey(
            commodity=args.commodity, state=args.state, district=args.district,
            market=args.market, variety=args.variety or "All",
            grade=args.grade or "All",
        ),
        start_date=args.start_date, end_date=args.end_date,
        target=args.target,
        horizons=[int(h) for h in args.horizons.split(",")],
        source=args.source,
    )

def cmd_forecast_build(args):
    """Build and print a summary of the forecasting dataset for one series."""
    setup_logging(args.verbose)
    cfg = _make_config(args)
    gap_cfg = GapConfig(short_gap_max=args.short_gap_max, method=args.gap_method)
    df = build_dataset(cfg, db_path=args.db, gap_cfg=gap_cfg)
    feats = add_features(df, horizons=cfg.horizons,
                         include_arrivals=not args.no_arrivals)
    status_counts = feats["value_status"].value_counts().to_dict()
    print("\n--- Forecasting Dataset ---")
    print(f"Series:        {cfg.key.label()}")
    print(f"Target:        {cfg.target}")
    print(f"Date range:    {feats['date'].min().date()} .. {feats['date'].max().date()}")
    print(f"Grid days:     {len(feats)}")
    print(f"Value status:  {status_counts}")
    print(f"Gap handling:  method={gap_cfg.method}, short_gap_max={gap_cfg.short_gap_max}")
    print(f"Horizons:      {cfg.horizons}")
    tgt_cols = [f"target_{h}d" for h in cfg.horizons]
    print("Valid targets: " + ", ".join(
        f"{c}={int(feats[c].notna().sum())}" for c in tgt_cols))
    if args.output:
        feats.to_parquet(args.output, index=False)
        print(f"Saved:         {args.output}")
    if args.show:
        cols = ["date", "target", "value_status", "modal_price_type",
                "lag_1", "lag_7", "rolling_mean_7"] + tgt_cols
        cols = [c for c in cols if c in feats.columns]
        print(feats[cols].tail(args.show).to_string(index=False))


def cmd_forecast_inspect(args):
    """Inspect a saved feature dataset parquet."""
    df = pd.read_parquet(args.path)
    print(f"\n--- Feature Dataset: {args.path} ---")
    print(f"Rows: {len(df)}  Cols: {len(df.columns)}")
    print("Columns:", list(df.columns))
    if "date" in df.columns:
        print(f"Date range: {df['date'].min()} .. {df['date'].max()}")
    for c in df.columns:
        if c.startswith("target_"):
            print(f"  {c}: {int(df[c].notna().sum())} valid / {len(df)}")
    if "value_status" in df.columns:
        print("  value_status:", df["value_status"].value_counts().to_dict())
    print("\nPreview:")
    print(df.head(args.limit).to_string(index=False))


def cmd_forecast_baseline(args):
    """Chronological-split walk-forward baseline evaluation for one series."""
    setup_logging(args.verbose)
    cfg = _make_config(args)
    gap_cfg = GapConfig(short_gap_max=args.short_gap_max, method=args.gap_method)
    base = build_dataset(cfg, db_path=args.db, gap_cfg=gap_cfg)
    feats = add_features(base, horizons=cfg.horizons,
                         include_arrivals=not args.no_arrivals)
    split = temporal_split(feats, train_frac=args.train_frac, val_frac=args.val_frac)
    print(f"\n--- Baseline Evaluation: {cfg.key.label()} ---")
    print(f"Target: {cfg.target}  |  split: train={len(split.train)} "
          f"val={len(split.validation)} test={len(split.test)}")
    print(f"Test period: {split.test['date'].min().date()} .. "
          f"{split.test['date'].max().date()}")
    rows = []
    for h in cfg.horizons:
        for b in ("last_value", "moving_average", "seasonal_naive"):
            m = walk_forward_evaluate(
                feats, horizon=h, baseline=b,
                min_history=args.min_history,
                start_frac=args.train_frac + args.val_frac,
            )
            rows.append({"horizon": f"{h}d", "baseline": b, **m})
    print("\n" + pd.DataFrame(rows).to_string(index=False))
    print("\n" + str(_readiness_from_dataset(cfg, base, max(cfg.horizons))))


def _readiness_from_dataset(cfg, base, max_horizon):
    summary = {
        "commodity": cfg.key.commodity, "state": cfg.key.state,
        "district": cfg.key.district, "market": cfg.key.market,
        "variety": cfg.key.variety, "grade": cfg.key.grade,
        "n_obs": len(base),
        "first_date": base["date"].min().date(),
        "last_date": base["date"].max().date(),
        "span_days": (base["date"].max() - base["date"].min()).days + 1,
        "obs_days": int(base["value_status"].ne("missing").sum()),
        "obs_with_qty": int(base["arrival_quantity"].notna().sum()),
        "modal_reported": int(base["modal_price_type"].eq("reported").sum()),
        "modal_imputed": int(base["modal_price_type"].eq("imputed").sum()),
        "modal_missing": int(base["value_status"].eq("missing").sum()),
        "n_varieties": 1, "n_grades": 1, "sources": "built-dataset",
    }
    return assess_series(pd.Series(summary), max_horizon=max_horizon)


def cmd_forecast_sparsity(args):
    """Daily vs weekly sparsity diagnostic for one series."""
    setup_logging(args.verbose)
    args.target = "modal_price"
    args.horizons = "1"
    cfg = _make_config(args)
    base = build_dataset(cfg, db_path=args.db,
                         gap_cfg=GapConfig(short_gap_max=args.short_gap_max,
                                           method=args.gap_method))
    stats = daily_vs_weekly_summary(base)
    print(format_sparsity_report(cfg.key.label(), stats))


def cmd_forecast_benchmarks(args):
    """Rank series by continuity and print readiness verdicts."""
    setup_logging(args.verbose)
    df = rank_benchmark_series(db_path=args.db, min_obs=args.min_obs, top_n=args.top)
    if df.empty:
        print("No series found.")
        return
    print(f"\n--- Top {len(df)} Series by Data Continuity ---")
    cols = ["commodity", "state", "district", "market", "variety", "grade",
            "n_obs", "first_date", "last_date", "span_days", "obs_days", "sources"]
    print(df[cols].to_string(index=False))
    print("\n--- Readiness ---")
    for _, row in df.iterrows():
        print(assess_series(row, max_horizon=7, min_obs=args.ready_min_obs))
        print()




def register_forecast_commands(subparsers):
    """Attach forecast-* subcommands to the existing collector CLI parser."""
    p_build = subparsers.add_parser(
        "forecast-build", help="Build forecasting dataset for one crop-market series")
    _add_series_args(p_build)
    p_build.add_argument("--target", type=str, default="modal_price",
                         choices=["modal_price", "arrival_quantity"],
                         help="Forecast target. NOTE: 'traded_quantity' is not "
                              "yet available (no real column); arrival_quantity "
                              "is SUPPLY, not demand.")
    p_build.add_argument("--horizons", type=str, default="1,3,7",
                         help="Comma-separated horizons in days, e.g. 1,3,7")
    p_build.add_argument("--short-gap-max", type=int, default=7)
    p_build.add_argument("--gap-method", type=str, default="ffill",
                         choices=["ffill", "none"])
    p_build.add_argument("--no-arrivals", action="store_true",
                         help="Skip arrival-quantity features")
    p_build.add_argument("--output", "-o", type=str, default=None,
                         help="Save feature dataset to parquet path")
    p_build.add_argument("--show", type=int, default=0, help="Preview rows")
    p_build.add_argument("--verbose", "-v", action="store_true")

    p_ins = subparsers.add_parser(
        "forecast-inspect", help="Inspect a saved forecasting feature dataset")
    p_ins.add_argument("path", type=str, help="Parquet path")
    p_ins.add_argument("--limit", type=int, default=10)
    p_ins.add_argument("--verbose", "-v", action="store_true")

    p_base = subparsers.add_parser(
        "forecast-baseline", help="Baseline evaluation for one series")
    _add_series_args(p_base)
    p_base.add_argument("--target", type=str, default="modal_price",
                        choices=["modal_price", "arrival_quantity"])
    p_base.add_argument("--horizons", type=str, default="1,3,7")
    p_base.add_argument("--train-frac", type=float, default=0.7)
    p_base.add_argument("--val-frac", type=float, default=0.15)
    p_base.add_argument("--min-history", type=int, default=7)
    p_base.add_argument("--short-gap-max", type=int, default=7)
    p_base.add_argument("--no-arrivals", action="store_true")
    p_base.add_argument("--gap-method", type=str, default="ffill",
                        choices=["ffill", "none"])
    p_base.add_argument("--verbose", "-v", action="store_true")

    p_spars = subparsers.add_parser(
        "forecast-sparsity",
        help="Compare daily vs weekly formulation for one sparse series")
    _add_series_args(p_spars)
    p_spars.add_argument("--short-gap-max", type=int, default=7)
    p_spars.add_argument("--gap-method", type=str, default="ffill",
                         choices=["ffill", "none"])
    p_spars.add_argument("--verbose", "-v", action="store_true")

    p_bench = subparsers.add_parser(
        "forecast-benchmarks",
        help="Rank series by continuity and print readiness verdicts")
    p_bench.add_argument("--db", type=str, default="data/mandi_data.duckdb")
    p_bench.add_argument("--min-obs", type=int, default=20)
    p_bench.add_argument("--top", type=int, default=10)
    p_bench.add_argument("--ready-min-obs", type=int, default=40)
    p_bench.add_argument("--verbose", "-v", action="store_true")


def _add_series_args(p):
    p.add_argument("--commodity", "-c", type=str, required=True)
    p.add_argument("--state", "-s", type=str, required=True)
    p.add_argument("--district", "-d", type=str, required=True)
    p.add_argument("--market", "-m", type=str, required=True)
    p.add_argument("--variety", type=str, default=None,
                   help="Exact variety; omit for all varieties")
    p.add_argument("--grade", "-g", type=str, default=None,
                   help="Exact grade; omit for all grades")
    p.add_argument("--start-date", type=str, default=None)
    p.add_argument("--end-date", type=str, default=None)
    p.add_argument("--source", type=str, default=None,
                   help="Source filter, e.g. datagov or ceda")
    p.add_argument("--db", type=str, default="data/mandi_data.duckdb")
