"""Probe candidate AGMARKNET metadata endpoints.

This script is for discovery only. It does not modify DuckDB or any
production data.
"""

from __future__ import annotations

import json

from data_collector.agmarknet_catalog_client import (
    AgmarknetCatalogClient,
)


CANDIDATES = [
    # Keep these as explicit candidates discovered from the existing
    # AGMARKNET investigation work. Add/remove only when verified.
    "/",
]


def main() -> int:
    client = AgmarknetCatalogClient()

    for path in CANDIDATES:
        print("=" * 72)
        print(f"PROBING: {path}")
        print("=" * 72)

        try:
            result = client.discover(path)

            if isinstance(result, str):
                print(result[:5000])
            else:
                print(
                    json.dumps(
                        result,
                        indent=2,
                        default=str,
                    )[:10000]
                )

        except Exception as exc:  # noqa: BLE001
            print(
                f"ERROR: {type(exc).__name__}: {exc}"
            )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())