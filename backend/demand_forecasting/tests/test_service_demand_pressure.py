"""ForecastService demand-pressure integration tests.

Synthetic DuckDB + tiny LightGBM pressure artifacts only; no live APIs.
The production forecasting source is AGMARKNET-direct.
"""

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
from forecasting.service import (  # noqa: E402
    ForecastService,
    _PRESSURE_SCORE_HIGH,
    _PRESSURE_SCORE_LOW,
    _current_pressure_category,
    _pressure_category,
)
from forecasting.service import SeriesIdentifier  # noqa: E402


IDENT = SeriesIdentifier(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
)

N_HISTORY = 150
PRICE_LOW = 1000.0
PRICE_STEP = 20.0
LABEL = "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"


def _write_db(
    path,
    with_arrivals=True,
    arrivals_end=None,
    data_end=None,
):
    data_end = data_end or pd.Timestamp("2025-10-30")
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

    start = data_end - pd.Timedelta(days=N_HISTORY - 1)
    dates = pd.date_range(start, data_end, freq="D")
    arrivals_end = arrivals_end or data_end

    rows = []
    for i, d in enumerate(dates):
        has_arr = with_arrivals and d <= arrivals_end
        p = PRICE_LOW + PRICE_STEP * np.sin(2 * np.pi * i / 30)
        rows.append(
            (
                d.date(),
                "Onion",
                "Maharashtra",
                "Pune",
                "Pune(Pimpri)",
                "Other",
                "FAQ",
                float(p - 20),
                float(p),
                float(p + 20),
                10.0 + i % 5 if has_arr else None,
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
    path,
    out_dir,
    horizon=1,
):
    mbase = build_pressure_base(
        path,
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
    if len(feats) < 10:
        raise ValueError("not enough feature rows to train")

    model, _ = train_gbt(
        feats,
        horizon,
        config=GBTConfig(
            n_estimators=5,
            num_leaves=8,
            seed=0,
        ),
        series_label=LABEL,
    )

    from forecasting.pressure_artifacts import pressure_artifact_path

    path_out = pressure_artifact_path(
        out_dir,
        "Pune(Pimpri)",
        horizon,
    )

    os.makedirs(
        os.path.dirname(path_out),
        exist_ok=True,
    )

    save_model(
        model,
        path_out,
    )

    return path_out


class TestDemandPressureWiring(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        self.db = os.path.join(
            self.dir,
            "test.duckdb",
        )
        _write_db(self.db)

    def tearDown(self):
        self.tmp.cleanup()

    def _svc(self, db=None, **kw):
        out_dir = os.path.join(
            self.dir,
            "artifacts",
        )

        os.makedirs(
            out_dir,
            exist_ok=True,
        )

        _train_pressure_artifact(
            self.db,
            out_dir,
            horizon=1,
        )

        return ForecastService(
            db_path=db or self.db,
            pressure_data_dir=out_dir,
            **kw,
        )

    def test_pressure_score_returned_alongside_price(self):
        resp = self._svc().full_outlook(
            IDENT,
            horizons=(1,),
        )

        self.assertTrue(resp.price_forecasts)
        self.assertEqual(
            resp.price_forecasts[0].model_path,
            "deterministic:MA3",
        )

        self.assertIsNotNone(resp.demand_pressure)
        dp = resp.demand_pressure
        self.assertIsNotNone(dp.pressure_score)
        self.assertIn(
            dp.pressure_category,
            ("LOW", "NORMAL", "HIGH"),
        )
        self.assertIn(
            "ESTIMATED PROXY",
            dp.disclaimer,
        )

    def test_pressure_category_thresholds(self):
        import math

        self.assertEqual(
            _pressure_category(0.5),
            "LOW",
        )
        self.assertEqual(
            _pressure_category(_PRESSURE_SCORE_LOW),
            "NORMAL",
        )
        self.assertEqual(
            _pressure_category(1.0),
            "NORMAL",
        )
        self.assertEqual(
            _pressure_category(_PRESSURE_SCORE_HIGH),
            "NORMAL",
        )
        self.assertEqual(
            _pressure_category(2.0),
            "HIGH",
        )
        self.assertIsNone(
            _pressure_category(None)
        )
        self.assertAlmostEqual(
            _PRESSURE_SCORE_LOW,
            math.exp(-0.084),
            places=6,
        )
        self.assertAlmostEqual(
            _PRESSURE_SCORE_HIGH,
            math.exp(0.427),
            places=6,
        )

    def test_current_pressure_fields(self):
        resp = self._svc().full_outlook(
            IDENT,
            horizons=(1,),
        )
        dp = resp.demand_pressure

        self.assertEqual(
            dp.current_pressure_category,
            _current_pressure_category(
                dp.latest_dpi
            ),
        )
        self.assertIn(
            dp.current_pressure_category,
            ("LOW", "NORMAL", "HIGH"),
        )
        self.assertEqual(
            dp.interpretation,
            dp.current_pressure_interpretation,
        )

    def test_price_and_pressure_are_independent(self):
        svc = self._svc()

        price = svc.price_forecast(
            IDENT,
            horizons=(1,),
        )

        self.assertEqual(
            price.price_forecasts[0].model_path,
            "deterministic:MA3",
        )
        self.assertIsNone(
            price.demand_pressure
        )

        full = svc.full_outlook(
            IDENT,
            horizons=(1,),
        )
        self.assertTrue(
            full.price_forecasts
        )
        self.assertIsNotNone(
            full.demand_pressure
        )

    def test_pressure_score_is_ratio_dpi(self):
        resp = self._svc().full_outlook(
            IDENT,
            horizons=(1,),
        )
        dp = resp.demand_pressure

        self.assertIsNotNone(
            dp.pressure_score
        )
        self.assertGreater(
            dp.pressure_score,
            0,
        )
        self.assertEqual(
            dp.predicted_dpi,
            dp.pressure_score,
        )
        self.assertIsNotNone(
            dp.latest_dpi
        )
        self.assertGreater(
            dp.latest_dpi,
            0,
        )

    def test_no_arrivals_means_no_pressure_score(self):
        db2 = os.path.join(
            self.dir,
            "no_arrivals.duckdb",
        )
        _write_db(
            db2,
            with_arrivals=False,
        )

        resp = self._svc(
            db=db2
        ).full_outlook(
            IDENT,
            horizons=(1,),
        )

        dp = resp.demand_pressure
        self.assertIsNotNone(dp)
        self.assertIsNone(
            dp.pressure_score
        )
        self.assertIsNone(
            dp.pressure_category
        )
        self.assertIsNotNone(
            dp.unavailable_reason
        )

    def test_stale_dpi_reports_staleness(self):
        db2 = os.path.join(
            self.dir,
            "stale.duckdb",
        )
        data_end = pd.Timestamp(
            "2025-10-30"
        )
        _write_db(
            db2,
            arrivals_end=(
                data_end - pd.Timedelta(days=60)
            ),
            data_end=data_end,
        )

        resp = self._svc(
            db=db2
        ).full_outlook(
            IDENT,
            horizons=(1,),
        )

        dp = resp.demand_pressure
        self.assertIsNotNone(dp)
        self.assertFalse(
            dp.dpi_is_current
        )
        self.assertGreater(
            dp.dpi_staleness_days,
            0,
        )
        self.assertTrue(
            any(
                "DPI is stale" in warning
                for warning in resp.warnings
            )
        )

    def test_same_series_accepts_normalized_market_spelling(self):
        trained = (
            "Onion | Maharashtra | Pune | Pune(Pimpri) | All | All"
        )
        wanted = (
            "Onion | Maharashtra | Pune | Pune Pimpri | All | All"
        )
        self.assertTrue(
            ForecastService._same_series(
                trained,
                wanted,
            )
        )

    def test_full_outlook_accepts_normalized_market_spelling(self):
        ident = SeriesIdentifier(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune Pimpri",
            variety="All",
            grade="All",
        )

        resp = self._svc().full_outlook(
            ident,
            horizons=(1,),
        )

        self.assertTrue(
            resp.price_forecasts
        )
        self.assertIsNotNone(
            resp.demand_pressure
        )


if __name__ == "__main__":
    unittest.main()
