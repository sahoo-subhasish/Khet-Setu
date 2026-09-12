"""ForecastService freshness tests for the AGMARKNET-direct architecture."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest

import duckdb
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from forecasting.dataset import GapConfig  # noqa: E402
from forecasting.demand_pressure import build_demand_pressure  # noqa: E402
from forecasting.features import add_features  # noqa: E402
from forecasting.model_gbt import GBTConfig, save_model, train_gbt  # noqa: E402
from forecasting.pressure_data import build_pressure_base  # noqa: E402
from forecasting.price_baseline import forecast_moving_average  # noqa: E402
from forecasting.series import SeriesConfig  # noqa: E402
from forecasting.service import (  # noqa: E402
    ForecastService,
    SeriesIdentifier,
)

IDENT = SeriesIdentifier(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
)
LABEL = "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"
AGMARKNET_END = pd.Timestamp("2025-10-30")
N_HISTORY = 150


def _write_db(
    path,
    arrivals_end=None,
    data_end=AGMARKNET_END,
    with_arrivals=True,
):
    con = duckdb.connect(path)
    con.execute(
        """
        CREATE TABLE daily_mandi_prices (
            arrival_date DATE,
            commodity VARCHAR,
            state VARCHAR,
            district VARCHAR,
            market VARCHAR,
            variety VARCHAR,
            grade VARCHAR,
            min_price DOUBLE,
            modal_price DOUBLE,
            max_price DOUBLE,
            arrival_quantity DOUBLE,
            price_unit VARCHAR,
            quantity_unit VARCHAR,
            modal_price_type VARCHAR,
            source VARCHAR
        )
        """
    )

    arrivals_end = arrivals_end or data_end
    start = data_end - pd.Timedelta(days=N_HISTORY - 1)
    dates = pd.date_range(
        start,
        data_end,
        freq="D",
    )

    rows = []
    for i, d in enumerate(dates):
        p = 1000.0 + 50.0 * np.sin(
            2 * np.pi * i / 30
        )
        has_arrival = (
            with_arrivals
            and d <= arrivals_end
        )

        rows.append(
            (
                d.date(),
                "Onion",
                "Maharashtra",
                "Pune",
                "Pune(Pimpri)",
                "Other",
                "FAQ",
                p - 20,
                p,
                p + 20,
                10.0 + i % 5
                if has_arrival
                else None,
                "Rs/Quintal",
                "Tonnes",
                "reported",
                "agmarknet-direct",
            )
        )

    con.executemany(
        "INSERT INTO daily_mandi_prices VALUES "
        "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rows,
    )
    con.close()


def _train_pressure_artifact(
    db_path,
    out_dir,
    horizon=1,
):
    mbase = build_pressure_base(
        db_path,
        GapConfig(),
        commodity="Onion",
        state="Maharashtra",
        district="Pune",
        market="Pune(Pimpri)",
    )
    dpi_frame = build_demand_pressure(
        mbase,
        variant="log",
    )
    feats = add_features(
        dpi_frame,
        horizons=[horizon],
        include_arrivals=True,
    )

    artifact, _ = train_gbt(
        feats,
        horizon=horizon,
        config=GBTConfig(
            n_estimators=5,
            num_leaves=8,
            seed=42,
        ),
        series_label=LABEL,
    )

    from forecasting.pressure_artifacts import pressure_artifact_path

    path = pressure_artifact_path(
        out_dir,
        "Pune(Pimpri)",
        horizon,
    )

    os.makedirs(
        os.path.dirname(path),
        exist_ok=True,
    )

    save_model(
        artifact,
        path,
    )
    return path


def _service(db_path, pressure_path=None, **kwargs):
    pressure_data_dir = (
        os.path.dirname(
            os.path.dirname(pressure_path)
        )
        if pressure_path
        else os.path.dirname(db_path)
    )

    return ForecastService(
        db_path=db_path,
        pressure_data_dir=pressure_data_dir,
        **kwargs,
    )


class TestFreshness(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        self.db = os.path.join(
            self.dir,
            "t.duckdb",
        )

    def tearDown(self):
        self.tmp.cleanup()

    def test_current_model_when_agmarknet_data_is_fresh(self):
        _write_db(self.db)

        service = _service(
            self.db
        )

        out = service.price_forecast(
            IDENT,
            horizons=(1,),
        )

        freshness = out.freshness

        self.assertTrue(
            freshness.forecast_is_current
        )
        self.assertEqual(
            freshness.inference_state,
            "current",
        )
        self.assertEqual(
            freshness.staleness_days,
            0,
        )
        self.assertEqual(
            freshness.model_as_of_date,
            str(AGMARKNET_END.date()),
        )
        self.assertEqual(
            freshness.latest_available_market_data_date,
            str(AGMARKNET_END.date()),
        )
        self.assertEqual(
            freshness.source_used_for_model,
            "agmarknet-direct",
        )
        self.assertEqual(
            freshness.source_used_for_latest_observation,
            "agmarknet-direct",
        )
        self.assertEqual(
            freshness.sources_in_database,
            ["Agmarknet-direct"],
        )
        self.assertEqual(
            freshness.warnings,
            [],
        )


    def test_missing_agmarknet_series_raises(self):
        _write_db(self.db)

        empty = SeriesIdentifier(
            commodity="Garlic",
            state="Punjab",
            district="Amritsar",
            market="Amritsar",
        )

        service = _service(self.db)

        with self.assertRaises(ValueError):
            service.price_forecast(
                empty,
                horizons=(1,),
            )

    def test_series_mismatch_is_not_silently_crossed(self):
        _write_db(self.db)

        other = SeriesIdentifier(
            commodity="Onion",
            state="Gujarat",
            district="Rajkot",
            market="Rajkot",
        )

        # There is no trained price artifact anymore, so deterministic MA3
        # legitimately forecasts any AGMARKNET-direct series that exists.
        # The invariant we need is that an actually absent series is rejected.
        with self.assertRaises(ValueError):
            _service(self.db).price_forecast(
                other,
                horizons=(1,),
            )

    def test_normalized_market_spelling_is_supported(self):
        _write_db(self.db)

        ident = SeriesIdentifier(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune Pimpri",
        )

        service = _service(self.db)
        out = service.price_forecast(
            ident,
            horizons=(1,),
        )

        self.assertEqual(
            len(out.price_forecasts),
            1,
        )
        self.assertEqual(
            out.price_forecasts[0].model_path,
            "deterministic:MA3",
        )

    def test_dpi_current_when_arrivals_are_fresh(self):
        _write_db(self.db)
        out_dir = os.path.join(
            self.dir,
            "artifacts",
        )
        os.makedirs(
            out_dir,
            exist_ok=True,
        )
        pressure_path = _train_pressure_artifact(
            self.db,
            out_dir,
        )

        out = _service(
            self.db,
            pressure_path=pressure_path,
        ).full_outlook(
            IDENT,
            horizons=(1,),
        )

        self.assertTrue(
            out.demand_pressure.dpi_is_current
        )
        self.assertEqual(
            out.demand_pressure.dpi_staleness_days,
            0,
        )

    def test_dpi_stale_when_arrivals_are_older(self):
        arr_end = (
            AGMARKNET_END
            - pd.Timedelta(days=30)
        )
        _write_db(
            self.db,
            arrivals_end=arr_end,
        )

        out_dir = os.path.join(
            self.dir,
            "artifacts",
        )
        os.makedirs(
            out_dir,
            exist_ok=True,
        )
        pressure_path = _train_pressure_artifact(
            self.db,
            out_dir,
        )

        out = _service(
            self.db,
            pressure_path=pressure_path,
        ).full_outlook(
            IDENT,
            horizons=(1,),
        )

        self.assertFalse(
            out.demand_pressure.dpi_is_current
        )
        self.assertGreaterEqual(
            out.demand_pressure.dpi_staleness_days,
            30,
        )
        self.assertTrue(
            any(
                "DPI is stale" in warning
                for warning in out.warnings
            )
        )

    def test_no_arrivals_means_no_pressure_score(self):
        _write_db(
            self.db,
            with_arrivals=False,
        )

        out = _service(
            self.db
        ).full_outlook(
            IDENT,
            horizons=(1,),
        )

        self.assertIsNone(
            out.demand_pressure.pressure_score
        )
        self.assertIsNone(
            out.demand_pressure.pressure_category
        )
        self.assertIsNotNone(
            out.demand_pressure.unavailable_reason
        )

    def test_price_forecast_is_deterministic_ma3(self):
        _write_db(self.db)

        service = _service(self.db)
        out = service.price_forecast(
            IDENT,
            horizons=(1, 3, 7),
        )

        self.assertEqual(
            len(out.price_forecasts),
            3,
        )
        self.assertTrue(
            all(
                point.model_path == "deterministic:MA3"
                for point in out.price_forecasts
            )
        )

        observed = pd.Series(
            [
                1000.0,
                1010.0,
                1020.0,
            ]
        )
        self.assertAlmostEqual(
            forecast_moving_average(
                observed,
                window=3,
            ),
            1010.0,
        )


if __name__ == "__main__":
    unittest.main()
