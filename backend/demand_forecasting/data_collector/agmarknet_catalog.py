"""Resolve Khet-Setu series selections using official AGMARKNET metadata."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from .agmarknet_catalog_client import (
    AgmarknetCatalogClient,
)
from .market_normalization import (
    normalize_market_name,
)


@dataclass(frozen=True)
class AgmarknetCatalogEntry:
    commodity: str
    state: str
    district: str
    market: str

    commodity_id: int
    state_id: int
    district_id: int
    market_id: Optional[int] = None


@dataclass(frozen=True)
class _StateDistrict:
    state_id: int
    state_name: str
    district_id: int
    district_name: str


def _norm(value: str) -> str:
    return str(value or "").strip().lower()


def _market_norm(value: str) -> str:
    return normalize_market_name(
        str(value or "")
    )


def _key(
    commodity: str,
    state: str,
    district: str,
    market: str,
) -> Tuple[str, str, str, str]:
    return (
        _norm(commodity),
        _norm(state),
        _norm(district),
        _market_norm(market),
    )


class AgmarknetCatalog:
    """In-memory AGMARKNET catalog loaded from official endpoints."""

    def __init__(
        self,
        client: Optional[AgmarknetCatalogClient] = None,
    ) -> None:
        self.client = (
            client
            or AgmarknetCatalogClient()
        )

        self._loaded = False

        self._commodities: Dict[
            str,
            Dict,
        ] = {}

        self._states: Dict[
            str,
            Dict,
        ] = {}

        self._districts: Dict[
            Tuple[str, str],
            _StateDistrict,
        ] = {}

        self._markets: Dict[
            Tuple[int, str],
            List[Dict],
        ] = {}

    def load(self) -> None:
        """Load commodity, state/district, and market catalogs."""
        if self._loaded:
            return

        # --------------------------------------------------------------
        # Commodities
        # --------------------------------------------------------------
        filters = self.client.get_filters()

        data = filters.get("data") or {}

        commodities = data.get(
            "cmdt_data"
        )

        if not isinstance(commodities, list):
            raise ValueError(
                "AGMARKNET filters missing data.cmdt_data"
            )

        for item in commodities:
            try:
                commodity_id = int(
                    item["cmdt_id"]
                )
                commodity_name = str(
                    item["cmdt_name"]
                ).strip()
            except (
                KeyError,
                TypeError,
                ValueError,
            ):
                continue

            self._commodities[
                _norm(commodity_name)
            ] = {
                "id": commodity_id,
                "name": commodity_name,
            }

        # --------------------------------------------------------------
        # States + districts
        # --------------------------------------------------------------
        states = self.client.list_all_states()

        for state in states:
            try:
                state_id = int(
                    state["id"]
                )
                state_name = str(
                    state["state_name"]
                ).strip()
            except (
                KeyError,
                TypeError,
                ValueError,
            ):
                continue

            state_key = _norm(state_name)

            self._states[state_key] = {
                "id": state_id,
                "name": state_name,
            }

            for district in (
                state.get("districts") or []
            ):
                try:
                    district_id = int(
                        district["id"]
                    )
                    district_name = str(
                        district["district_name"]
                    ).strip()
                except (
                    KeyError,
                    TypeError,
                    ValueError,
                ):
                    continue

                self._districts[
                    (
                        state_key,
                        _norm(district_name),
                    )
                ] = _StateDistrict(
                    state_id=state_id,
                    state_name=state_name,
                    district_id=district_id,
                    district_name=district_name,
                )

        self._loaded = True

    def _commodity(
        self,
        name: str,
    ) -> Dict:
        self.load()

        try:
            return self._commodities[
                _norm(name)
            ]
        except KeyError as exc:
            raise ValueError(
                f"AGMARKNET commodity not found: {name!r}"
            ) from exc

    def _district(
        self,
        state: str,
        district: str,
    ) -> _StateDistrict:
        self.load()

        state_key = _norm(state)
        district_key = _norm(district)

        try:
            return self._districts[
                (state_key, district_key)
            ]
        except KeyError as exc:
            raise ValueError(
                f"AGMARKNET district not found: "
                f"{district!r} in {state!r}"
            ) from exc

    def _markets_for(
        self,
        commodity_id: int,
        state_id: int,
    ) -> List[Dict]:
        key = (
            commodity_id,
            state_id,
        )

        if key not in self._markets:
            rows = (
                self.client.list_markets_for_commodity(
                    commodity_id
                )
            )

            self._markets[key] = [
                row
                for row in rows
                if int(row.get("state_id", -1))
                == state_id
            ]

        return self._markets[key]

    def resolve(
        self,
        commodity: str,
        state: str,
        district: str,
        market: str,
    ) -> AgmarknetCatalogEntry:
        """Resolve one Khet-Setu series against AGMARKNET."""
        cmdt = self._commodity(
            commodity
        )

        district_info = self._district(
            state,
            district,
        )

        markets = self._markets_for(
            cmdt["id"],
            district_info.state_id,
        )

        wanted_market = _market_norm(
            market
        )

        matches = [
            row
            for row in markets
            if _market_norm(
                str(row.get("market_name", ""))
            ) == wanted_market
        ]

        if not matches:
            raise ValueError(
                "AGMARKNET market not found for "
                f"{commodity!r} / {state!r} / "
                f"{district!r} / {market!r}"
            )

        if len(matches) > 1:
            raise ValueError(
                "AGMARKNET returned multiple markets "
                "with the same normalized name for "
                f"{state!r}: {market!r}. "
                "Refusing to choose arbitrarily."
            )

        row = matches[0]

        return AgmarknetCatalogEntry(
            commodity=cmdt["name"],
            state=district_info.state_name,
            district=district_info.district_name,
            market=str(
                row["market_name"]
            ).strip(),
            commodity_id=int(
                cmdt["id"]
            ),
            state_id=int(
                district_info.state_id
            ),
            district_id=int(
                district_info.district_id
            ),
            market_id=(
                int(row["market_id"])
                if row.get("market_id") is not None
                else None
            ),
        )

    def resolve_scope(
        self,
        commodity: str,
        state: str,
        district: str,
        market: str,
    ):
        """Resolve to the forecasting/data-collection scope object."""
        from .agmarknet_scope import AgmarknetScope

        entry = self.resolve(
            commodity,
            state,
            district,
            market,
        )

        return AgmarknetScope(
            commodity=entry.commodity,
            state=entry.state,
            district=entry.district,
            market=entry.market,
            commodity_id=entry.commodity_id,
            state_id=entry.state_id,
            district_id=entry.district_id,
            market_id=entry.market_id,
        )

    def is_verified(
        self,
        commodity: str,
        state: str,
        district: str,
        market: str,
    ) -> bool:
        try:
            self.resolve(
                commodity,
                state,
                district,
                market,
            )
            return True
        except ValueError:
            return False