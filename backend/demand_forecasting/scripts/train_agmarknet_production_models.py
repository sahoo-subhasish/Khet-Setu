"""
Train and refresh production Market Demand Pressure models.

Production architecture:

    AGMARKNET-direct
          |
          v
    canonical DuckDB
          |
          v
    Market Demand Pressure (log-DPI)
          |
          v
    LightGBM pressure model
          |
          v
    market-scoped artifact

Production modal-price forecasting is NOT trained here.
Price forecasting uses the deterministic MA3 baseline for 1/3/7 days.

Run from:

    backend/demand_forecasting

Example:

    python scripts/train_agmarknet_production_models.py
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict


# ---------------------------------------------------------------------------
# Import-path bootstrap
# ---------------------------------------------------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
DEMAND_FORECASTING_DIR = SCRIPT_DIR.parent

if str(DEMAND_FORECASTING_DIR) not in sys.path:
    sys.path.insert(
        0,
        str(DEMAND_FORECASTING_DIR),
    )


import duckdb
import lightgbm as lgb

from forecasting.dataset import GapConfig
from forecasting.demand_pressure import build_demand_pressure
from forecasting.features import add_features
from forecasting.model_gbt import (
    GBTConfig,
    ImputationCounts,
    TrainedGBT,
    feature_columns,
    save_model,
    train_gbt,
)
from forecasting.pressure_artifacts import pressure_artifact_path
from forecasting.pressure_data import build_pressure_base


DEFAULT_DB = "data/mandi_data.duckdb"
DEFAULT_DATA_DIR = "data"
DEFAULT_REPORT = (
    "data/agmarknet_pressure_model_refresh.json"
)

DEFAULT_HORIZONS = (1, 3, 7)

DEFAULT_PRESSURE_CONFIGS = {
    1: GBTConfig(
        num_leaves=31,
        learning_rate=0.05,
        min_child_samples=20,
        reg_lambda=1.0,
        n_estimators=25,
        seed=42,
    ),
    3: GBTConfig(
        num_leaves=31,
        learning_rate=0.05,
        min_child_samples=20,
        reg_lambda=1.0,
        n_estimators=12,
        seed=42,
    ),
    7: GBTConfig(
        num_leaves=15,
        learning_rate=0.03,
        min_child_samples=50,
        reg_lambda=10.0,
        n_estimators=18,
        seed=42,
    ),
}


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def parse_args():
    parser = argparse.ArgumentParser(
        description=(
            "Train production AGMARKNET-direct "
            "Market Demand Pressure models."
        )
    )

    parser.add_argument(
        "--db",
        default=DEFAULT_DB,
        help="Canonical DuckDB path.",
    )

    parser.add_argument(
        "--data-dir",
        default=DEFAULT_DATA_DIR,
        help="Artifact/data root.",
    )

    parser.add_argument(
        "--report",
        default=DEFAULT_REPORT,
        help="JSON report output path.",
    )

    parser.add_argument(
        "--commodity",
        default="Onion",
    )

    parser.add_argument(
        "--state",
        default="Maharashtra",
    )

    parser.add_argument(
        "--district",
        default="Pune",
    )

    parser.add_argument(
        "--market",
        default="Pune(Pimpri)",
    )

    parser.add_argument(
        "--start-date",
        default=None,
        help=(
            "Optional training-history start date "
            "(YYYY-MM-DD)."
        ),
    )

    parser.add_argument(
        "--end-date",
        default=None,
        help=(
            "Optional training-history end date "
            "(YYYY-MM-DD)."
        ),
    )

    return parser.parse_args()


# ---------------------------------------------------------------------------
# Source integrity
# ---------------------------------------------------------------------------

def assert_database_is_agmarknet_only(
    db_path: str,
) -> None:
    """
    Verify directly from canonical DuckDB that only AGMARKNET-direct
    observations exist for daily_mandi_prices.

    This does not depend on build_pressure_base() exposing a source column.
    """
    con = duckdb.connect(
        db_path,
        read_only=True,
    )

    try:
        rows = con.execute(
            """
            SELECT
                LOWER(TRIM(COALESCE(source, ''))) AS source,
                COUNT(*) AS n
            FROM daily_mandi_prices
            GROUP BY 1
            ORDER BY 1
            """
        ).fetchall()

    finally:
        con.close()

    sources = {
        str(source).strip().lower()
        for source, _ in rows
        if str(source).strip()
    }

    if sources != {
        "agmarknet-direct"
    }:
        raise ValueError(
            "Canonical daily_mandi_prices is not AGMARKNET-direct-only. "
            f"Sources found: {sorted(sources)}"
        )


# ---------------------------------------------------------------------------
# Pressure feature construction
# ---------------------------------------------------------------------------

def build_pressure_features(
    db_path: str,
    commodity: str,
    state: str,
    district: str,
    market: str,
    start_date: str | None = None,
    end_date: str | None = None,
):
    """
    Build the exact pressure feature matrix for the selected AGMARKNET-direct
    series and optional training date window.

    Source integrity is checked directly against DuckDB because
    build_pressure_base() returns the analytical pressure frame rather than
    the original source field.
    """
    assert_database_is_agmarknet_only(
        db_path
    )

    base = build_pressure_base(
        db_path=db_path,
        gap_cfg=GapConfig(),
        commodity=commodity,
        state=state,
        district=district,
        market=market,
        start_date=start_date,
        end_date=end_date,
    )

    if base is None or base.empty:
        raise ValueError(
            "No AGMARKNET-direct pressure data exists for "
            f"{commodity} / {state} / {district} / {market}"
            + (
                f" in range {start_date}..{end_date}"
                if start_date or end_date
                else ""
            )
            + "."
        )

    print(
        f"Pressure base rows: {len(base):,}"
    )

    dpi_frame = build_demand_pressure(
        base,
        variant="log",
    )

    if dpi_frame.empty:
        raise ValueError(
            "Demand-pressure frame is empty."
        )

    feats = add_features(
        dpi_frame,
        horizons=list(DEFAULT_HORIZONS),
        include_arrivals=False,
    )

    if feats.empty:
        raise ValueError(
            "Pressure feature matrix is empty."
        )

    return base, dpi_frame, feats

# ---------------------------------------------------------------------------
# One horizon
# ---------------------------------------------------------------------------

def train_pressure_horizon(
    feats,
    horizon: int,
    config: GBTConfig,
    series_label: str,
    output_path: str,
) -> Dict[str, Any]:
    """
    Evaluate the pressure model chronologically and then fit the final
    production artifact on all available target rows.
    """
    print(
        f"\n--- Pressure horizon {horizon}d ---"
    )

    # ------------------------------------------------------------------
    # Evaluation
    # ------------------------------------------------------------------

    evaluation_artifact, metrics = train_gbt(
        feats,
        horizon=horizon,
        series_label=series_label,
        train_frac=0.70,
        val_frac=0.15,
        config=config,
    )

    print(
        "Evaluation rows:",
        metrics.get("n_eval"),
    )

    print(
        "Strict observed rows:",
        metrics.get("n_strict_observed"),
    )

    models = metrics.get(
        "models",
        {},
    )

    gbt_metrics = models.get(
        "gbt_ml"
    )

    if gbt_metrics:
        print(
            "GBT MAE:",
            gbt_metrics.get(
                "mae"
            ),
        )

        print(
            "GBT RMSE:",
            gbt_metrics.get(
                "rmse"
            ),
        )

        print(
            "GBT sMAPE:",
            gbt_metrics.get(
                "smape"
            ),
        )

    strict_models = metrics.get(
        "models_strict_observed",
        {},
    )

    strict_gbt = strict_models.get(
        "gbt_ml"
    )

    if strict_gbt:
        print(
            "Strict GBT MAE:",
            strict_gbt.get(
                "mae"
            ),
        )

    # ------------------------------------------------------------------
    # Final production fit
    # ------------------------------------------------------------------

    target_col = (
        f"target_{horizon}d"
    )

    if target_col not in feats.columns:
        raise ValueError(
            f"Missing target column {target_col!r}."
        )

    target_mask = (
        feats[target_col].notna()
    )

    columns = feature_columns(
        feats
    )

    if not columns:
        raise ValueError(
            "No model feature columns available."
        )

    X = feats.loc[
        target_mask,
        columns,
    ].astype(
        "float64"
    )

    y = feats.loc[
        target_mask,
        target_col,
    ].astype(
        "float64"
    )

    if X.empty:
        raise ValueError(
            f"No training rows for pressure "
            f"horizon {horizon}."
        )

    model = lgb.LGBMRegressor(
        **config.lgb_params()
    )

    started = time.perf_counter()

    model.fit(
        X,
        y,
    )

    train_time = (
        time.perf_counter()
        - started
    )

    # ------------------------------------------------------------------
    # Imputation accounting
    # ------------------------------------------------------------------

    train_imputed = 0

    if "target_is_imputed" in feats.columns:
        train_imputed = int(
            feats.loc[
                target_mask,
                "target_is_imputed",
            ].sum()
        )

    artifact = TrainedGBT(
        model=model,
        feature_names=list(
            columns
        ),
        horizon=horizon,
        config=config,
        series_label=series_label,
        split_sizes={
            "train": len(X),
            "validation": 0,
            "test": 0,
        },
        imputation=ImputationCounts(
            train_rows=len(X),
            validation_rows=0,
            test_rows=0,
            train_imputed=train_imputed,
            validation_imputed=0,
            test_imputed=0,
            test_strict_observed=0,
        ),
        train_time_sec=train_time,
        feature_importance={
            column: float(value)
            for column, value in sorted(
                zip(
                    columns,
                    model.feature_importances_,
                ),
                key=lambda pair: -pair[1],
            )
        },
    )

    os.makedirs(
        os.path.dirname(
            output_path
        ),
        exist_ok=True,
    )

    save_model(
        artifact,
        output_path,
    )

    print(
        f"Final training rows: {len(X):,}"
    )

    print(
        f"Final training time: {train_time:.4f}s"
    )

    print(
        f"Saved artifact: {output_path}"
    )

    return {
        "horizon": horizon,
        "artifact": output_path,
        "evaluation": metrics,
        "final_training_rows": len(X),
        "final_training_time_sec": train_time,
        "feature_names": list(columns),
        "feature_importance": {
            column: float(value)
            for column, value in sorted(
                zip(
                    columns,
                    model.feature_importances_,
                ),
                key=lambda pair: -pair[1],
            )
        },
        "imputation": {
            "train_rows": len(X),
            "train_imputed": train_imputed,
            "validation_rows": 0,
            "validation_imputed": 0,
            "test_rows": 0,
            "test_imputed": 0,
            "test_strict_observed": 0,
        },
    }


# ---------------------------------------------------------------------------
# Full training
# ---------------------------------------------------------------------------

def train_pressure_models(
    db_path: str,
    data_dir: str,
    commodity: str,
    state: str,
    district: str,
    market: str,
    start_date: str | None = None,
    end_date: str | None = None,
) -> Dict[str, Any]:
    print(
        "\n" + "=" * 72
    )
    print(
        "AGMARKNET-DIRECT PRESSURE MODEL REFRESH"
    )
    print(
        "=" * 72
    )

    print(
        f"Series: {commodity} / "
        f"{state} / {district} / {market}"
    )

    print(
        "Source: AGMARKNET-direct"
    )

    if start_date or end_date:
        print(
            "Training range: "
            f"{start_date or 'beginning'} -> "
            f"{end_date or 'latest'}"
        )

    _, _, feats = build_pressure_features(
        db_path=db_path,
        commodity=commodity,
        state=state,
        district=district,
        market=market,
        start_date=start_date,
        end_date=end_date,
    )

    series_label = (
        f"{commodity} | "
        f"{state} | "
        f"{district} | "
        f"{market} | "
        f"All | All"
    )

    outputs: Dict[str, Any] = {}

    for horizon in DEFAULT_HORIZONS:
        config = DEFAULT_PRESSURE_CONFIGS[
            horizon
        ]

        output_path = pressure_artifact_path(
            data_dir,
            market,
            horizon,
        )

        outputs[str(horizon)] = (
            train_pressure_horizon(
                feats=feats,
                horizon=horizon,
                config=config,
                series_label=series_label,
                output_path=output_path,
            )
        )

    return {
        "source": "agmarknet-direct",
        "series": {
            "commodity": commodity,
            "state": state,
            "district": district,
            "market": market,
            "variety": "All",
            "grade": "All",
        },
        "training_range": {
            "start_date": start_date,
            "end_date": end_date,
        },
        "pressure_models": outputs,
    }


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    args = parse_args()

    db_path = os.path.abspath(
        args.db
    )

    data_dir = os.path.abspath(
        args.data_dir
    )

    report_path = os.path.abspath(
        args.report
    )

    if not os.path.exists(
        db_path
    ):
        raise FileNotFoundError(
            f"DuckDB not found: {db_path}"
        )

    result = train_pressure_models(
        db_path=db_path,
        data_dir=data_dir,
        commodity=args.commodity,
        state=args.state,
        district=args.district,
        market=args.market,
        start_date=args.start_date,
        end_date=args.end_date,
    )

    os.makedirs(
        os.path.dirname(
            report_path
        ),
        exist_ok=True,
    )

    with open(
        report_path,
        "w",
        encoding="utf-8",
    ) as handle:
        json.dump(
            result,
            handle,
            indent=2,
            default=str,
        )

    print(
        "\n" + "=" * 72
    )
    print(
        "PRESSURE MODEL REFRESH COMPLETE"
    )
    print(
        "=" * 72
    )

    print(
        f"Report: {report_path}"
    )

    print(
        "Production price forecasting: deterministic MA3"
    )


if __name__ == "__main__":
    main()