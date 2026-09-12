"""
Market-scoped Market Demand Pressure artifact resolution.

AGMARKNET-direct is the sole production source.

Artifacts are stored as:

    data/pressure/<market-key>/_gbt_pressure_h<h>.joblib

Market names are converted into deterministic filesystem-safe keys.

Examples:

    Pune(Pimpri) -> punepimpri
    Pune Pimpri  -> punepimpri
    Lasalgaon    -> lasalgaon

There is deliberately NO legacy/global artifact fallback.
"""

from __future__ import annotations

import os
import re


ARTIFACT_NAME = "_gbt_pressure_h{h}.joblib"

_UNSAFE = re.compile(
    r"[^a-z0-9]+"
)


def market_key(
    market: str,
) -> str:
    """
    Convert a market name into a deterministic filesystem-safe key.

    Examples:
        Pune(Pimpri) -> punepimpri
        Pune Pimpri  -> punepimpri
    """
    key = _UNSAFE.sub(
        "",
        str(market).strip().lower(),
    )

    if not key:
        raise ValueError(
            f"Cannot derive a market key from {market!r}."
        )

    return key


def pressure_artifact_dir(
    data_dir: str,
    market: str,
) -> str:
    """
    Return the directory containing the market-scoped pressure artifacts.
    """
    return os.path.join(
        data_dir,
        "pressure",
        market_key(market),
    )


def pressure_artifact_path(
    data_dir: str,
    market: str,
    horizon: int,
) -> str:
    """
    Return the market-scoped pressure artifact path.

    The path may not exist. Callers are responsible for checking existence
    before loading the artifact.
    """
    return os.path.join(
        pressure_artifact_dir(
            data_dir,
            market,
        ),
        ARTIFACT_NAME.format(
            h=int(horizon)
        ),
    )