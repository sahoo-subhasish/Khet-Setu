"""Verified AGMARKNET scopes.

The catalog owns the actual verified identifiers.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class AgmarknetScope:
    commodity: str
    state: str
    district: str
    market: str

    commodity_id: int
    state_id: int
    district_id: int
    market_id: int | None = None


PUNE_PIMPRI_ONION = AgmarknetScope(
    commodity="Onion",
    state="Maharashtra",
    district="Pune",
    market="Pune(Pimpri)",
    commodity_id=23,
    state_id=20,
    district_id=364,
    market_id=2148,
)