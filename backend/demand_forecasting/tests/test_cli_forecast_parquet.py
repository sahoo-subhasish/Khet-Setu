"""Regression tests for forecast-inspect Parquet loading.

Covers multi-fragment datasets where compatible string columns use different
physical encodings (string / large_string / dictionary<string>), single-file
fallback, and rejection of genuinely incompatible logical types.
"""

import argparse
import io
import os
import tempfile
import unittest
from contextlib import redirect_stdout

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from backend.demand_forecasting.forecasting.cli_forecast import (
    _load_feature_dataset,
    cmd_forecast_inspect,
)


def _tiny_frame(commodity_values, extra_none_col=False):
    df = pd.DataFrame({
        "arrival_date": pd.to_datetime(
            ["2024-01-01"] * len(commodity_values)),
        "commodity": commodity_values,
        "market": ["Pune(Pimpri)"] * len(commodity_values),
        "modal_price": [1500.0] * len(commodity_values),
    })
    if extra_none_col:
        # Column that exists in only one fragment (all-null elsewhere).
        df["quantity_unit"] = [None] * len(commodity_values)
    return df


def _write(df, path, commodity_type):
    tbl = pa.Table.from_pandas(df, preserve_index=False)
    idx = tbl.column_names.index("commodity")
    col = tbl.column("commodity")
    if commodity_type != col.type:
        col = col.cast(commodity_type)
    tbl = tbl.set_column(idx, "commodity", col)
    pq.write_table(tbl, path)


class TestForecastInspectParquetLoading(unittest.TestCase):
    def _tmpdir(self):
        d = tempfile.mkdtemp(prefix="fc_inspect_")
        self.addCleanup(lambda: None)
        return d

    def test_mixed_string_encodings_directory(self):
        """string vs large_string vs dictionary<string> fragments load fine."""
        d = self._tmpdir()
        _write(_tiny_frame(["Onion", "Onion"]),
               os.path.join(d, "a.parquet"), pa.large_string())
        _write(_tiny_frame(["Tomato"]),
               os.path.join(d, "b.parquet"), pa.string())
        _write(_tiny_frame(["Wheat"]),
               os.path.join(d, "c.parquet"),
               pa.dictionary(pa.int32(), pa.large_string()))
        df = _load_feature_dataset(d)
        self.assertEqual(len(df), 4)
        self.assertEqual(sorted(df["commodity"].unique().tolist()),
                         ["Onion", "Tomato", "Wheat"])
        # logical values unchanged; nothing silently dropped
        self.assertEqual(df["commodity"].tolist(),
                         ["Onion", "Onion", "Tomato", "Wheat"])
        self.assertEqual(df["modal_price"].sum(), 6000.0)

    def test_column_present_in_only_some_fragments(self):
        """Missing columns become null instead of failing the merge."""
        d = self._tmpdir()
        _write(_tiny_frame(["Onion"], extra_none_col=True),
               os.path.join(d, "a.parquet"), pa.large_string())
        _write(_tiny_frame(["Tomato"], extra_none_col=False),
               os.path.join(d, "b.parquet"), pa.large_string())
        df = _load_feature_dataset(d)
        self.assertEqual(len(df), 2)
        self.assertIn("quantity_unit", df.columns)
        self.assertTrue(df["quantity_unit"].isna().all())

    def test_single_file_still_works(self):
        d = self._tmpdir()
        path = os.path.join(d, "one.parquet")
        _write(_tiny_frame(["Onion"]), path, pa.large_string())
        df = _load_feature_dataset(path)
        self.assertEqual(len(df), 1)
        self.assertEqual(df["commodity"].tolist(), ["Onion"])

    def test_cmd_forecast_inspect_end_to_end(self):
        """The CLI command runs against a mixed-encoding dataset directory."""
        d = self._tmpdir()
        _write(_tiny_frame(["Onion"]),
               os.path.join(d, "a.parquet"), pa.large_string())
        _write(_tiny_frame(["Tomato"]),
               os.path.join(d, "b.parquet"),
               pa.dictionary(pa.int32(), pa.string()))
        buf = io.StringIO()
        with redirect_stdout(buf):
            cmd_forecast_inspect(argparse.Namespace(path=d, limit=5,
                                                    verbose=False))
        out = buf.getvalue()
        self.assertIn("Rows: 2", out)
        self.assertIn("commodity", out)

    def test_incompatible_logical_types_rejected(self):
        """string vs int64 for the same column must raise, not coerce."""
        d = self._tmpdir()
        _write(_tiny_frame(["Onion"]),
               os.path.join(d, "a.parquet"), pa.large_string())
        _write(_tiny_frame([1]),
               os.path.join(d, "b.parquet"), pa.int64())
        with self.assertRaises(pa.lib.ArrowTypeError):
            _load_feature_dataset(d)

    def test_incompatible_numeric_types_rejected(self):
        """double vs int64 for the same column must raise, not coerce."""
        d = self._tmpdir()
        df = _tiny_frame(["Onion"])
        _write(df, os.path.join(d, "a.parquet"), pa.large_string())
        tbl = pa.Table.from_pandas(df, preserve_index=False)
        pq.write_table(
            tbl.set_column(0, "modal_price",
                           tbl.column("modal_price").cast(pa.int64())),
            os.path.join(d, "b.parquet"))
        with self.assertRaises(pa.lib.ArrowTypeError):
            _load_feature_dataset(d)


if __name__ == "__main__":
    unittest.main()
