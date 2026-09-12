"""Focused tests: AGMARKNET monthly client + CSV normalization (mocked HTTP)."""

import os
import sys
import unittest
from unittest import mock

import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from data_collector.client_agmarknet import (  # noqa: E402
    AgmarknetClient, AgmarknetError, parse_month_response, select_market,
)
from data_collector.agmarknet_csv import (  # noqa: E402
    canonical_daily_series, parse_ddmmyyyy, read_raw_csv,
)

from data_collector.agmarknet_catalog import (
    AgmarknetCatalog,
)

RAW = {
    "arrival_date": "05/09/2026", "state": "Maharashtra",
    "district": "Pune", "market": "Pune(Pimpri)", "commodity": "Onion",
    "variety": "Local", "grade": "FAQ", "min_price": "1600",
    "modal_price": "2700", "max_price": "3800", "arrival_quantity": "2.5",
}
OTHER = {**RAW, "market": "Pune APMC", "modal_price": "100"}


class TestClientParsing(unittest.TestCase):
    def test_parse_month_response_all_markets(self):
        recs = parse_month_response([RAW, OTHER])
        self.assertEqual(len(recs), 2)
        self.assertEqual({r["market"] for r in recs},
                         {"Pune(Pimpri)", "Pune APMC"})

    def test_parse_wrapped_payload(self):
        recs = parse_month_response({"records": [RAW]})
        self.assertEqual(len(recs), 1)
        self.assertEqual(recs[0]["arrival_date"], "2026-09-05")

    def test_parse_invalid_numeric_becomes_none(self):
        recs = parse_month_response([{**RAW, "modal_price": "N/A",
                                      "arrival_quantity": ""}])
        self.assertIsNone(recs[0]["modal_price"])
        self.assertIsNone(recs[0]["arrival_quantity"])

    def test_onion_and_date_parsing(self):
        recs = parse_month_response([RAW])
        self.assertEqual(recs[0]["commodity"], "Onion")
        self.assertEqual(recs[0]["arrival_date"], "2026-09-05")

    def test_select_market_normalizes_whitespace(self):
        recs = parse_month_response([RAW, OTHER])
        picked = select_market(recs, "Pune(Pimpri)  ")
        self.assertEqual(len(picked), 1)
        self.assertEqual(picked[0]["market"], "Pune(Pimpri)")
        # 'Pune(Pimpri) Apmc' is canonically equivalent to 'Pune(Pimpri)'
        self.assertEqual(len(select_market(recs, "Pune(Pimpri) Apmc")), 1)

    def test_parse_unrecognized_shape_raises(self):
        with self.assertRaises(AgmarknetError):
            parse_month_response("not-json-shape")

    def test_http_error_raises(self):
        client = AgmarknetClient(pacing=0)
        m = mock.Mock()
        m.status_code = 500
        m.headers = {"Content-Type": "application/json"}
        m.json.return_value = []
        resp = mock.Mock(status_code=500, headers={"Content-Type": "application/json"})
        resp.raise_for_status.side_effect = None
        with mock.patch.object(client.session, "get", return_value=resp):
            with mock.patch("data_collector.client_agmarknet.time.sleep"):
                with self.assertRaises(AgmarknetError):
                    client.fetch_month(2026, 9)

    def test_captcha_html_rejected(self):
        client = AgmarknetClient(pacing=0)
        resp = mock.Mock(status_code=200,
                         headers={"Content-Type": "text/html"},
                         text="<html>CAPTCHA</html>")
        with mock.patch.object(client.session, "get", return_value=resp):
            with mock.patch("data_collector.client_agmarknet.time.sleep"):
                with self.assertRaises(AgmarknetError):
                    client.fetch_month(2026, 9)

    def test_timeout_retries_then_raises(self):
        import requests as _rq
        client = AgmarknetClient(pacing=0)
        with mock.patch.object(client.session, "get",
                               side_effect=_rq.Timeout("t")):
            with mock.patch("data_collector.client_agmarknet.time.sleep"):
                with self.assertRaises(AgmarknetError):
                    client.fetch_month(2026, 9)

    def test_select_market_accepts_explicit_market(self):
        records = [
            {"market": "Pune(Pimpri)", "x": 1},
            {"market": "Pune(Pimpri) Apmc", "x": 2},
            {"market": "Mumbai", "x": 3},
        ]

        out = select_market(records, "Pune(Pimpri)")

        self.assertEqual(len(out), 2)

    def test_select_market_requires_explicit_market(self):
        records = [
            {"market": "Pune(Pimpri)", "x": 1},
        ]

        with self.assertRaises(TypeError):
            select_market(records)


class TestCsvNormalization(unittest.TestCase):
    def setUp(self):
        import tempfile
        self._tmp = tempfile.mkdtemp()

    def _write(self, rows):
        import csv
        path = os.path.join(self._tmp, "raw.csv")
        cols = ["date", "market", "commodity", "variety", "arrival_qty_mt",
                "min_price_rs_quintal", "max_price_rs_quintal",
                "modal_price_rs_quintal"]
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader()
            for r in rows:
                w.writerow(r)
        return path

    def test_parse_ddmmyyyy(self):
        self.assertEqual(parse_ddmmyyyy("10/01/2010").strftime("%Y-%m-%d"),
                         "2010-01-10")
        self.assertIsNone(parse_ddmmyyyy("not-a-date"))
        self.assertIsNone(parse_ddmmyyyy(""))

    def test_single_row_passthrough(self):
        row = dict(date="01/01/2022", market="Pune(Pimpri)", commodity="Onion",
                   variety="Local", arrival_qty_mt="3.5",
                   min_price_rs_quintal="1000", max_price_rs_quintal="1600",
                   modal_price_rs_quintal="1300")
        canon = canonical_daily_series(self._write([row]))
        self.assertEqual(len(canon), 1)
        r = canon.iloc[0]
        self.assertEqual(r["arrival_date"], "2022-01-01")
        self.assertEqual(r["arrival_quantity"], 3.5)
        self.assertEqual(r["modal_price"], 1300)
        self.assertEqual(r["source"], "Agmarknet-direct")
        self.assertEqual(r["variety"], "Local")

    def test_multi_variety_weighted_modal(self):
        rows = [
            dict(date="02/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="Local", arrival_qty_mt="1.0",
                 min_price_rs_quintal="900", max_price_rs_quintal="1500",
                 modal_price_rs_quintal="1200"),
            dict(date="02/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="FAQ", arrival_qty_mt="3.0",
                 min_price_rs_quintal="1100", max_price_rs_quintal="1700",
                 modal_price_rs_quintal="1400"),
        ]
        canon = canonical_daily_series(self._write(rows))
        r = canon.iloc[0]
        # (1200*1 + 1400*3)/4 = 1350 ; arrivals summed = 4.0
        self.assertAlmostEqual(r["modal_price"], 1350.0)
        self.assertEqual(r["arrival_quantity"], 4.0)
        self.assertEqual(r["variety"], "Mixed")
        self.assertEqual(r["n_raw_rows"], 2)
        self.assertIn("2022-01-02", canon.attrs["duplicate_dates"])

    def test_missing_arrival_falls_back_to_max_arrival_row(self):
        rows = [
            dict(date="03/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="Local", arrival_qty_mt="",
                 min_price_rs_quintal="800", max_price_rs_quintal="1200",
                 modal_price_rs_quintal="1000"),
            dict(date="03/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="FAQ", arrival_qty_mt="2.0",
                 min_price_rs_quintal="1000", max_price_rs_quintal="1400",
                 modal_price_rs_quintal="1200"),
        ]
        canon = canonical_daily_series(self._write(rows))
        self.assertEqual(canon.iloc[0]["modal_price"], 1200)
        self.assertEqual(canon.iloc[0]["arrival_quantity"], 2.0)

    def test_invalid_numerics_become_none(self):
        rows = [dict(date="04/01/2022", market="Pune(Pimpri)",
                     commodity="Onion", variety="Local", arrival_qty_mt="x",
                     min_price_rs_quintal="1000", max_price_rs_quintal="1600",
                     modal_price_rs_quintal="N/A")]
        canon = canonical_daily_series(self._write(rows))
        self.assertIsNone(canon.iloc[0]["arrival_quantity"])
        self.assertIsNone(canon.iloc[0]["modal_price"])
        self.assertEqual(canon.iloc[0]["min_price"], 1000)

    def test_market_and_commodity_filter_and_gaps(self):
        rows = [
            dict(date="01/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="Local", arrival_qty_mt="1", min_price_rs_quintal="1",
                 max_price_rs_quintal="2", modal_price_rs_quintal="2"),
            dict(date="02/01/2022", market="Other Market", commodity="Onion",
                 variety="Local", arrival_qty_mt="1", min_price_rs_quintal="1",
                 max_price_rs_quintal="2", modal_price_rs_quintal="2"),
            dict(date="03/01/2022", market="Pune(Pimpri)", commodity="Tomato",
                 variety="Local", arrival_qty_mt="1", min_price_rs_quintal="1",
                 max_price_rs_quintal="2", modal_price_rs_quintal="2"),
        ]
        canon = canonical_daily_series(self._write(rows))
        self.assertEqual(list(canon["arrival_date"]), ["2022-01-01"])
        # no fabricated days: only 1 canonical row from 3 raw rows

    def test_exact_duplicates_deduplicated_not_summed(self):
        row = dict(date="06/01/2022", market="Pune(Pimpri)", commodity="Onion",
                   variety="Local", arrival_qty_mt="2.0",
                   min_price_rs_quintal="1000", max_price_rs_quintal="1400",
                   modal_price_rs_quintal="1200")
        exact_dup = dict(row)  # identical in every relevant field
        canon = canonical_daily_series(self._write([row, exact_dup]))
        r = canon.iloc[0]
        # NOT summed: stays as the single reported observation
        self.assertEqual(len(canon), 1)
        self.assertEqual(r["n_raw_rows"], 1)
        self.assertEqual(r["arrival_quantity"], 2.0)
        self.assertEqual(r["modal_price"], 1200)
        self.assertEqual(r["variety"], "Local")
        self.assertEqual(canon.attrs["exact_duplicate_rows_removed"], 1)
        self.assertNotIn("2022-01-06", canon.attrs["duplicate_dates"])

    def test_multiple_varieties_still_aggregated(self):
        rows = [
            dict(date="07/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="Local", arrival_qty_mt="1.0",
                 min_price_rs_quintal="900", max_price_rs_quintal="1500",
                 modal_price_rs_quintal="1200"),
            dict(date="07/01/2022", market="Pune(Pimpri)", commodity="Onion",
                 variety="FAQ", arrival_qty_mt="3.0",
                 min_price_rs_quintal="1100", max_price_rs_quintal="1700",
                 modal_price_rs_quintal="1400"),
        ]
        canon = canonical_daily_series(self._write(rows))
        r = canon.iloc[0]
        self.assertEqual(len(canon), 1)
        self.assertEqual(r["arrival_quantity"], 4.0)      # sum
        self.assertAlmostEqual(r["modal_price"], 1350.0)  # weighted
        self.assertEqual(r["min_price"], 900)             # min
        self.assertEqual(r["max_price"], 1700)            # max
        self.assertEqual(r["variety"], "Mixed")
        self.assertEqual(canon.attrs["multi_variety_dates"], ["2022-01-07"])

    def test_units_and_provenance(self):
        row = dict(date="05/01/2022", market="Pune(Pimpri)", commodity="Onion",
                   variety="Local", arrival_qty_mt="1",
                   min_price_rs_quintal="1", max_price_rs_quintal="2",
                   modal_price_rs_quintal="2")
        canon = canonical_daily_series(self._write([row]))
        self.assertEqual(canon.iloc[0]["price_unit"], "Rs/Quintal")
        self.assertEqual(canon.iloc[0]["quantity_unit"], "Metric Tonnes")
        self.assertEqual(canon.iloc[0]["state"], "Maharashtra")
        self.assertEqual(canon.iloc[0]["district"], "Pune")


if __name__ == "__main__":
    unittest.main()

