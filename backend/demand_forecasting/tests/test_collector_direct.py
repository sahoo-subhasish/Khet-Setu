from __future__ import annotations

import unittest
from unittest.mock import Mock

from data_collector.collector import MandiDataCollector
from data_collector.models import CollectionFilter, CollectionResult


class TestCollectorDirectRouting(unittest.TestCase):
    def setUp(self):
        self.collector = MandiDataCollector.__new__(
            MandiDataCollector
        )

        self.collector.direct_collector = Mock()
        self.collector.storage = Mock()

    def test_agmarknet_direct_routes_to_direct_collector(self):
        expected = CollectionResult(
            status="SUCCESS",
            valid_records=1,
        )

        self.collector.direct_collector.collect.return_value = expected

        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-01",
            end_date="2026-09-11",
            source="agmarknet-direct",
        )

        result = self.collector.collect(
            filters,
            save_db=False,
            export_parquet=False,
        )

        self.assertIs(
            result,
            expected,
        )

        self.collector.direct_collector.collect.assert_called_once_with(
            filters,
            save_db=False,
            export_parquet=False,
        )


    def test_agmarknet_alias_routes_to_direct_collector(self):
        expected = CollectionResult(
            status="SUCCESS",
        )

        self.collector.direct_collector.collect.return_value = expected

        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-01",
            end_date="2026-09-11",
            source="agmarknet",
        )

        result = self.collector.collect(
            filters,
            save_db=False,
            export_parquet=False,
        )

        self.assertIs(
            result,
            expected,
        )




if __name__ == "__main__":
    unittest.main()