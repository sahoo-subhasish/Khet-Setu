"""Market-scoped Market Demand Pressure artifact resolution.

Market Demand Pressure models are market-specific: every market has its own
trained artifacts, its own chronological validation, and its own series
identity. Artifact SELECTION is deterministic and separate from series
identity VALIDATION (service._check_series) -- both must agree before a
pressure forecast is served.

Design:
    data/pressure/<market-key>/_gbt_pressure_h{h}.joblib

The market key is a deterministic, filesystem-safe slug derived ONLY from
the canonical market name (lowercase, alphanumeric). User-supplied strings
can therefore never traverse paths. Equivalent market spellings
("Pune(Pimpri)", "Pune Pimpri") resolve to the same key.

Backward compatibility: the pre-existing Pune(Pimpri) production artifacts
live at data/_gbt_pressure_h{h}.joblib with no market in the filename. They
remain valid and are NOT moved or duplicated; the "punepimpri" key has an
explicit legacy fallback to those paths. Any other market has NO fallback --
a market with data but no trained artifact stays non-forecastable.
"""

from __future__ import annotations

import os
import re

# Keys that may fall back to the legacy (pre-multi-market) artifact layout.
# Only Pune(Pimpri) has legacy production artifacts.
LEGACY_FALLBACK_KEYS = frozenset({"punepimpri"})

_ARTIFACT_NAME = "_gbt_pressure_h{h}.joblib"
_UNSAFE = re.compile(r"[^a-z0-9]+")


def market_key(market: str) -> str:
    """Deterministic filesystem-safe key for a market name.

    Lowercase; every non-alphanumeric character is dropped, so
    "Pune(Pimpri)", "Pune Pimpri" and "pune pimpri" all map to "punepimpri",
    while "Lasalgaon" maps to "lasalgaon". Raises ValueError for names that
    reduce to nothing (never produces an empty/unsafe path component).
    """
    key = _UNSAFE.sub("", str(market).strip().lower())
    if not key:
        raise ValueError(f"cannot derive a safe market key from {market!r}")
    return key


def pressure_artifact_dir(data_dir: str, market: str) -> str:
    """Directory holding the market-specific pressure artifacts."""
    return os.path.join(data_dir, "pressure", market_key(market))


def pressure_artifact_path(data_dir: str, market: str, horizon: int,
                           legacy_fmt: str | None = None) -> str:
    """Resolve the pressure artifact path for a market+horizon.

    Primary: data_dir/pressure/<key>/_gbt_pressure_h<h>.joblib
    Legacy fallback: only for markets listed in LEGACY_FALLBACK_KEYS
    (i.e. Pune(Pimpri)), pointing at the pre-refactor artifact path
    (legacy_fmt formatted with h) when the scoped file does not exist.

    The returned path may not exist -- existence handling and
    series-label validation stay with the caller/service.
    """
    key = market_key(market)
    scoped = os.path.join(pressure_artifact_dir(data_dir, market),
                          _ARTIFACT_NAME.format(h=int(horizon)))
    if os.path.exists(scoped):
        return scoped
    if legacy_fmt and key in LEGACY_FALLBACK_KEYS:
        return legacy_fmt.format(h=int(horizon))
    return scoped
