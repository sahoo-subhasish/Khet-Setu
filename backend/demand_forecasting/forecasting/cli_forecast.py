"""CLI commands for the forecasting sub-package.

Adds four commands to the existing collector CLI (wired in data_collector/cli.py):
  forecast-build      : build the forecasting feature dataset for one series
  forecast-inspect    : inspect a built feature dataset
  forecast-baseline   : run baseline evaluation for one series
  forecast-benchmarks : rank series by data continuity / readiness
"""

import logging
import os

import pandas as pd
import pyarrow as pa
import pyarrow.dataset as pa_ds

from .series import SeriesKey, SeriesConfig
from .dataset import build_dataset, GapConfig, daily_vs_weekly_summary, format_sparsity_report
from .demand_pressure import build_demand_pressure
from .features import add_features
from .evaluation import temporal_split, walk_forward_evaluate
from .readiness import assess_series, rank_benchmark_series
from .walk_forward import default_windows, evaluate_window, summarize
from .intervals import (  # noqa: E402
    calibrate_from_residuals, evaluate_calibration_oos, price_oos_residuals,
    save_calibration,
)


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


def _compatible_string_type(t: pa.DataType) -> bool:
    """True for string / large_string / dictionary<values=string-like>."""
    if t in (pa.string(), pa.large_string()):
        return True
    if pa.types.is_dictionary(t):
        return _compatible_string_type(t.value_type)
    return False


def _promoted_field(name: str, types: list) -> pa.Field:
    """Chooses the unified Arrow type for one column across fragments.

    Compatible string encodings (string, large_string, dictionary<string>)
    are promoted to large_string; a null-typed (all-null) column adopts the
    first concrete type seen. Genuinely incompatible logical types raise
    ArrowTypeError instead of being silently coerced.
    """
    concrete = [t for t in types if not pa.types.is_null(t)]
    if not concrete:
        return pa.field(name, pa.null())
    first = concrete[0]
    if all(t == first for t in concrete):
        return pa.field(name, first)
    if all(_compatible_string_type(t) for t in concrete):
        return pa.field(name, pa.large_string())
    if all(pa.types.is_timestamp(t) and t.tz for t in concrete):
        # Same logical instants, different tz metadata -> normalize to UTC.
        return pa.field(name, pa.timestamp(concrete[0].unit, tz="UTC"))
    raise pa.lib.ArrowTypeError(
        f"Parquet fragments have incompatible types for column {name!r}: "
        f"{[str(t) for t in sorted({str(t) for t in concrete})]}. "
        "Refusing to coerce logically different types.")


def _unified_schema(schema_list: list) -> pa.Schema:
    """Merges fragment schemas, one field at a time (order-stable)."""
    seen: "dict[str, list]" = {}
    order: "list[str]" = []
    for schema in schema_list:
        for field in schema:
            if field.name not in seen:
                seen[field.name] = []
                order.append(field.name)
            if not any(t == field.type for t in seen[field.name]):
                seen[field.name].append(field.type)
    return pa.schema([_promoted_field(n, seen[n]) for n in order])


def _align_table(tbl: pa.Table, schema: pa.Schema) -> pa.Table:
    """Casts one fragment table to the unified schema (values preserved)."""
    arrays = []
    for field in schema:
        if field.name in tbl.column_names:
            col = tbl.column(field.name)
            if col.type != field.type:
                col = col.cast(field.type)
            arrays.append(col.combine_chunks())
        else:
            arrays.append(pa.array([None] * tbl.num_rows, type=field.type))
    return pa.Table.from_arrays(arrays, schema=schema)


def _load_feature_dataset(path: str) -> pd.DataFrame:
    """Loads a feature-dataset Parquet file OR a multi-file dataset directory.

    Plain ``pd.read_parquet`` fails on directory datasets whose fragments
    store compatible string columns with different physical encodings
    (large_string vs dictionary<string>) -- e.g. a hive-partitioned tree
    where a partition key is also present in-file. This loader:

      * reads directories as a flat PyArrow dataset (partitioning disabled,
        since partition keys such as ``commodity`` are already stored
        in-file; the stored logical values are never changed),
      * promotes only compatible string encodings to a common type,
      * raises ArrowTypeError for genuinely incompatible logical types,
      * falls back to ``pd.read_parquet`` for single files.
    """
    if os.path.isfile(path):
        return pd.read_parquet(path)
    dataset = pa_ds.dataset(path, format="parquet", partitioning=None)
    schema = _unified_schema(
        [frag.physical_schema for frag in dataset.get_fragments()])
    tables = [
        _align_table(frag.to_table(), schema)
        for frag in dataset.get_fragments()
    ]
    if not tables:
        return pd.DataFrame()
    table = pa.concat_tables(tables)
    return table.to_pandas()


def cmd_forecast_inspect(args):
    """Inspect a saved feature dataset parquet (file or dataset directory)."""
    df = _load_feature_dataset(args.path)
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




def cmd_forecast_train(args):
    """Train the per-horizon LightGBM model and compare against baselines."""
    setup_logging(args.verbose)
    from .model_gbt import GBTConfig, train_gbt, save_model
    args.horizons = str(args.horizon)  # _make_config expects the CSV form
    cfg = _make_config(args)
    gap_cfg = GapConfig(short_gap_max=args.short_gap_max, method=args.gap_method)
    base = build_dataset(cfg, db_path=args.db, gap_cfg=gap_cfg)
    feats = add_features(base, horizons=[args.horizon],
                         include_arrivals=not args.no_arrivals)
    horizon = args.horizon
    artifact, metrics = train_gbt(
        feats, horizon=horizon, series_label=cfg.key.label(),
        train_frac=args.train_frac, val_frac=args.val_frac,
        config=GBTConfig(seed=args.seed),
    )
    print(f"\n--- GBT Training: {cfg.key.label()} ---")
    print(f"Target: {cfg.target}  |  horizon: {horizon}d  |  "
          f"model: LightGBM (seed={artifact.config.seed})")
    print(f"Split sizes: {artifact.split_sizes}")
    imp = artifact.imputation
    print(f"Imputed rows (target filled, not observed): "
          f"train={imp.train_imputed}/{imp.train_rows} "
          f"val={imp.validation_imputed}/{imp.validation_rows} "
          f"test={imp.test_imputed}/{imp.test_rows}")
    print(f"Strictly-observed future targets in test: "
          f"{imp.test_strict_observed}")
    print(f"Features ({len(artifact.feature_names)}): "
          f"{artifact.feature_names}")
    print(f"Params: {artifact.config.lgb_params()}")
    print(f"Training time: {artifact.train_time_sec:.2f}s")
    print(f"Top importance: {dict(list(artifact.feature_importance.items())[:8])}")
    rows = [{"model": name, **m} for name, m in metrics["models"].items()]
    print(f"\nTest rows evaluated: {metrics['n_eval']} "
          f"(strictly observed: {metrics['n_strict_observed']})")
    print(pd.DataFrame(rows).to_string(index=False))
    print("\nStrictly-observed-only evaluation:")
    print(pd.DataFrame(
        [{"model": name, **m} for name, m in
         metrics["models_strict_observed"].items()]).to_string(index=False))
    if args.output:
        save_model(artifact, args.output)
        print(f"\nSaved model: {args.output}")


def cmd_forecast_predict(args):
    """Load a saved GBT model and predict the next horizon value."""
    setup_logging(args.verbose)
    from .model_gbt import load_model
    artifact = load_model(args.model)
    args.horizons = str(artifact.horizon)  # _make_config expects the CSV form
    cfg = _make_config(args)
    gap_cfg = GapConfig(short_gap_max=args.short_gap_max, method=args.gap_method)
    base = build_dataset(cfg, db_path=args.db, gap_cfg=gap_cfg)
    feats = add_features(base, horizons=[artifact.horizon],
                         include_arrivals=not args.no_arrivals)
    last_date = feats["date"].iloc[-1]
    pred = artifact.predict_matrix(feats.iloc[[-1]])[0]
    print(f"\n--- GBT Prediction: {cfg.key.label()} ---")
    print(f"Model:      {args.model} (horizon {artifact.horizon}d, "
          f"trained on {artifact.series_label})")
    print(f"Last date:  {pd.Timestamp(last_date).date()}")
    print(f"Forecast:   {artifact.horizon}d ahead "
          f"-> {pd.Timestamp(last_date).date() + pd.Timedelta(days=artifact.horizon)}")
    print(f"Predicted {cfg.target}: {pred:.2f}")


def cmd_forecast_walk_forward(args):
    """Walk-forward / rolling-backtest evaluation of the demand-pressure system."""
    setup_logging(args.verbose)
    import json as _json
    cfg = _make_config(args)
    gap_cfg = GapConfig(short_gap_max=args.short_gap_max, method=args.gap_method)
    base = build_dataset(cfg, db_path=args.db, gap_cfg=gap_cfg)
    ratio_dpi = build_demand_pressure(base, variant="ratio")
    log_dpi = build_demand_pressure(base, variant="log")
    windows = default_windows(tuple(int(y) for y in args.test_years.split(",")))
    horizons = tuple(int(h) for h in args.horizons.split(","))
    ratio_feats = add_features(ratio_dpi, horizons=list(horizons),
                               include_arrivals=False)
    log_feats = add_features(log_dpi, horizons=list(horizons),
                             include_arrivals=False)
    rows = []
    for w in windows:
        print(f"window {w.name}: train<={w.train_end} test {w.test_start}..{w.test_end}",
              flush=True)
        rows.extend(evaluate_window(ratio_feats, log_feats, w,
                                    horizons=list(horizons)))
    summary = summarize(rows)
    report = {
        "series": cfg.key.label(), "target": cfg.target,
        "windows": [w.as_dict() for w in windows],
        "disclaimer": ("Demand Pressure is an ESTIMATED PROXY target; arrivals "
                       "are SUPPLY, not demand."),
        "summary": summary, "rows": rows,
    }
    with open(args.output, "w", encoding="utf-8") as f:
        _json.dump(report, f, indent=2, default=str)
    print(f"\nSaved walk-forward report: {args.output}")


def cmd_forecast_calibrate(args):
    """Build/persist a per-horizon empirical price-interval calibration, and
    report out-of-sample coverage/width. No model artifacts are retrained."""
    setup_logging(args.verbose)
    import json as _json
    cfg = _make_config(args)
    gap_cfg = GapConfig(short_gap_max=args.short_gap_max, method=args.gap_method)
    base = build_dataset(cfg, db_path=args.db, gap_cfg=gap_cfg)
    horizons = tuple(int(h) for h in args.horizons.split(","))
    residuals = price_oos_residuals(base, horizons=horizons,
                                    n_folds=args.n_folds,
                                    include_arrivals=not args.no_arrivals,
                                    seed=int(args.seed))
    cals = calibrate_from_residuals(residuals,
                                    quantiles=tuple(float(q) for q in
                                                    args.quantiles.split(",")))
    if args.output:
        save_calibration(cals, args.output)
    oos = evaluate_calibration_oos(base, horizons=horizons,
                                   n_folds=args.n_folds,
                                   include_arrivals=not args.no_arrivals,
                                   seed=int(args.seed),
                                   quantiles=tuple(float(q) for q in
                                                   args.quantiles.split(",")))
    report = {
        "series": cfg.key.label(),
        "quantiles": [float(q) for q in args.quantiles.split(",")],
        "per_horizon": {str(h): {**cals[h].metadata(),
                                 "oos": oos.get(h, {})}
                        for h in sorted(horizons) if h in cals},
    }
    if args.eval_output:
        with open(args.eval_output, "w", encoding="utf-8") as f:
            _json.dump(report, f, indent=2, default=str)
        print(f"\nSaved interval report: {args.eval_output}")
    for h in sorted(horizons):
        c = cals.get(h)
        o = oos.get(h, {})
        if c is None:
            continue
        print(f"  h={h}d n_cal={c.n} lo_p={c.lo_percentile:.2f} "
              f"hi_p={c.hi_percentile:.2f} | OOS n={o.get('n_eval')} "
              f"coverage={o.get('coverage_rate')} "
              f"mean_width={o.get('mean_width')}")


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

    p_train = subparsers.add_parser(
        "forecast-train",
        help="Train the LightGBM forecaster for one series/horizon and "
             "compare against baselines")
    _add_series_args(p_train)
    p_train.add_argument("--target", type=str, default="modal_price",
                         choices=["modal_price", "arrival_quantity"])
    p_train.add_argument("--horizon", type=int, default=7,
                         help="Forecast horizon in days (direct model)")
    p_train.add_argument("--train-frac", type=float, default=0.7)
    p_train.add_argument("--val-frac", type=float, default=0.15)
    p_train.add_argument("--seed", type=int, default=42)
    p_train.add_argument("--short-gap-max", type=int, default=7)
    p_train.add_argument("--gap-method", type=str, default="ffill",
                         choices=["ffill", "none"])
    p_train.add_argument("--no-arrivals", action="store_true")
    p_train.add_argument("--output", "-o", type=str, default=None,
                         help="Save trained model to this path (joblib)")
    p_train.add_argument("--verbose", "-v", action="store_true")

    p_pred = subparsers.add_parser(
        "forecast-predict",
        help="Predict the next value using a saved GBT model")
    _add_series_args(p_pred)
    p_pred.add_argument("--model", type=str, required=True,
                        help="Path to a saved model from forecast-train")
    p_pred.add_argument("--target", type=str, default="modal_price",
                        choices=["modal_price", "arrival_quantity"])
    p_pred.add_argument("--short-gap-max", type=int, default=7)
    p_pred.add_argument("--gap-method", type=str, default="ffill",
                        choices=["ffill", "none"])
    p_pred.add_argument("--no-arrivals", action="store_true")
    p_pred.add_argument("--verbose", "-v", action="store_true")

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

    p_wf = subparsers.add_parser(
        "forecast-walk-forward",
        help="Walk-forward / rolling-backtest evaluation of the DPI models vs baselines")
    _add_series_args(p_wf)
    p_wf.add_argument("--target", type=str, default="modal_price",
                      choices=["modal_price", "arrival_quantity"])
    p_wf.add_argument("--test-years", type=str, default="2023,2024,2025",
                      help="Comma-separated calendar years to use as test windows")
    p_wf.add_argument("--horizons", type=str, default="1,3,7")
    p_wf.add_argument("--short-gap-max", type=int, default=7)
    p_wf.add_argument("--gap-method", type=str, default="ffill",
                      choices=["ffill", "none"])
    p_wf.add_argument("--output", "-o", type=str,
                      default="data/walk_forward_report.json")
    p_wf.add_argument("--verbose", "-v", action="store_true")

    p_cal = subparsers.add_parser(
        "forecast-calibrate",
        help="Build per-horizon empirical price prediction intervals (OOS residuals)")
    _add_series_args(p_cal)
    p_cal.add_argument("--target", type=str, default="modal_price",
                       choices=["modal_price", "arrival_quantity"])
    p_cal.add_argument("--horizons", type=str, default="1,3,7")
    p_cal.add_argument("--quantiles", type=str, default="0.10,0.90",
                       help="Comma-separated lo,hi residual quantiles")
    p_cal.add_argument("--n-folds", type=int, default=4)
    p_cal.add_argument("--seed", type=int, default=42)
    p_cal.add_argument("--no-arrivals", action="store_true")
    p_cal.add_argument("--short-gap-max", type=int, default=7)
    p_cal.add_argument("--gap-method", type=str, default="ffill",
                       choices=["ffill", "none"])
    p_cal.add_argument("--output", "-o", type=str,
                       default="data/price_interval_calibration.json")
    p_cal.add_argument("--eval-output", type=str,
                       default="data/price_interval_report.json")
    p_cal.add_argument("--verbose", "-v", action="store_true")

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
