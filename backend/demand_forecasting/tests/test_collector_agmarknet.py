from __future__ import annotations

import unittest
from unittest.mock import Mock

from data_collector.collector import (
    MandiDataCollector,
)
from data_collector.models import (
    CollectionFilter,
    CollectionResult,
)


class TestCollectorAgmarknetRouting(unittest.TestCase):
    def setUp(self):
        self.collector = MandiDataCollector.__new__(
            MandiDataCollector
        )

        self.collector.direct_collector = Mock()
        self.collector.storage = Mock()

    def _filters(
        self,
        source="agmarknet-direct",
    ):
        return CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            source=source,
        )

    def test_direct_source_routes_to_direct_collector(self):
        expected = CollectionResult(
            status="SUCCESS",
            valid_records=3,
        )

        self.collector.direct_collector.collect.return_value = (
            expected
        )

        result = self.collector.collect(
            self._filters(),
            save_db=False,
            export_parquet=False,
        )

        self.assertIs(
            result,
            expected,
        )

        self.collector.direct_collector.collect.assert_called_once_with(
            self._filters(),
            save_db=False,
            export_parquet=False,
        )


    def test_agmarknet_alias_routes_to_direct_collector(self):
        expected = CollectionResult(
            status="SUCCESS",
        )

        self.collector.direct_collector.collect.return_value = (
            expected
        )

        result = self.collector.collect(
            self._filters(
                source="agmarknet"
            ),
            save_db=False,
            export_parquet=False,
        )

        self.assertIs(
            result,
            expected,
        )

    def test_direct_source_passes_validation_to_direct_collector(self):
        expected = CollectionResult(
            status="SUCCESS",
        )

        self.collector.direct_collector.collect.return_value = expected

        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district=None,
            market=None,
            start_date="2026-09-09",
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

    def test_default_cli_style_source_is_direct(self):
        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            source="agmarknet-direct",
        )

        expected = CollectionResult(
            status="SUCCESS",
            valid_records=3,
        )

        self.collector.direct_collector.collect.return_value = expected

        result = self.collector.collect(
            filters,
            save_db=False,
            export_parquet=False,
        )

        self.assertIs(
            result,
            expected,
        )

    def test_agmarknet_alias_is_direct(self):
        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
            source="agmarknet",
        )

        expected = CollectionResult(
            status="SUCCESS",
        )

        self.collector.direct_collector.collect.return_value = expected

        result = self.collector.collect(
            filters,
            save_db=False,
            export_parquet=False,
        )

        self.assertIs(
            result,
            expected,
        )
        
    def test_non_agmarknet_source_is_rejected(self):
        filters = CollectionFilter(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-01",
            end_date="2026-09-11",
            source="some-other-source",
        )

        with self.assertRaises(ValueError):
            self.collector.collect(
                filters,
                save_db=False,
                export_parquet=False,
            )


    def test_collect_historical_uses_agmarknet_direct(self):
        expected = CollectionResult(
            status="SUCCESS",
            valid_records=3,
        )

        self.collector.direct_collector.collect.return_value = expected

        result = self.collector.collect_historical(
            commodity="Onion",
            state="Maharashtra",
            district="Pune",
            market="Pune(Pimpri)",
            start_date="2026-09-09",
            end_date="2026-09-11",
        )

        self.assertIs(
            result,
            expected,
        )

        self.collector.direct_collector.collect.assert_called_once()

if __name__ == "__main__":
    unittest.main()