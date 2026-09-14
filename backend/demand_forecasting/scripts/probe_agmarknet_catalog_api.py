"""Validate the official AGMARKNET catalog endpoints."""

from __future__ import annotations

import os
import sys

_DIR = os.path.dirname(
    os.path.dirname(
        os.path.abspath(__file__)
    )
)

if _DIR not in sys.path:
    sys.path.insert(0, _DIR)

from data_collector.agmarknet_catalog import (  # noqa: E402
    AgmarknetCatalog,
)


def main() -> int:
    catalog = AgmarknetCatalog()

    print("=" * 72)
    print("AGMARKNET CATALOG VALIDATION")
    print("=" * 72)

    entry = catalog.resolve(
        "Onion",
        "Maharashtra",
        "Pune",
        "Pune(Pimpri)",
    )

    print("Resolved:")
    print(f"  Commodity:    {entry.commodity}")
    print(f"  Commodity ID: {entry.commodity_id}")
    print(f"  State:        {entry.state}")
    print(f"  State ID:     {entry.state_id}")
    print(f"  District:     {entry.district}")
    print(f"  District ID:  {entry.district_id}")
    print(f"  Market:       {entry.market}")
    print(f"  Market ID:    {entry.market_id}")

    print()
    print("Catalog validation: OK")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())