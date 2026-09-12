"""Official AGMARKNET 2.0 catalog client."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

import requests


BASE_URL = "https://api.agmarknet.gov.in/v1"

DEFAULT_HEADERS = {
    "Accept": "application/json, text/plain, */*",
    "Origin": "https://agmarknet.gov.in",
    "Referer": "https://agmarknet.gov.in/",
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
}


class AgmarknetCatalogError(RuntimeError):
    """Raised when an AGMARKNET catalog request fails."""


class AgmarknetCatalogClient:
    """Read-only client for AGMARKNET metadata/catalog endpoints."""

    def __init__(
        self,
        base_url: str = BASE_URL,
        timeout: float = 30.0,
        session: Optional[requests.Session] = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.session = session or requests.Session()
        self.session.headers.update(DEFAULT_HEADERS)

    def _get(
        self,
        path: str,
        params: Optional[Dict[str, Any]] = None,
    ) -> Any:
        url = (
            path
            if path.startswith("http")
            else f"{self.base_url}/{path.lstrip('/')}"
        )

        try:
            response = self.session.get(
                url,
                params=params,
                timeout=self.timeout,
            )
        except requests.RequestException as exc:
            raise AgmarknetCatalogError(
                f"AGMARKNET catalog request failed: {exc}"
            ) from exc

        if not response.ok:
            raise AgmarknetCatalogError(
                f"AGMARKNET catalog returned HTTP "
                f"{response.status_code} for {url}: "
                f"{response.text[:500]}"
            )

        try:
            return response.json()
        except ValueError as exc:
            raise AgmarknetCatalogError(
                f"AGMARKNET returned non-JSON response for {url}: "
                f"{response.text[:500]}"
            ) from exc

    def get_filters(self) -> Dict[str, Any]:
        """Return the AGMARKNET filter catalog."""
        payload = self._get(
            "/daily-price-arrival/filters"
        )

        if not isinstance(payload, dict):
            raise AgmarknetCatalogError(
                "Unexpected /daily-price-arrival/filters response"
            )

        return payload

    def list_states(
        self,
        page: int = 1,
    ) -> Dict[str, Any]:
        """Return one page of state/district metadata."""
        payload = self._get(
            "/location/state",
            params={"page": page},
        )

        if not isinstance(payload, dict):
            raise AgmarknetCatalogError(
                "Unexpected /location/state response"
            )

        return payload

    def list_all_states(self) -> List[Dict[str, Any]]:
        """Fetch all state pages."""
        first = self.list_states(page=1)

        pagination = first.get("pagination") or {}
        total_pages = int(
            pagination.get("total_pages", 1)
        )

        states = list(
            first.get("states") or []
        )

        for page in range(2, total_pages + 1):
            payload = self.list_states(page=page)
            states.extend(
                payload.get("states") or []
            )

        return states

    def list_market_category(self) -> Any:
        """Return AGMARKNET market categories."""
        return self._get(
            "/list-market-category"
        )

    def list_markets_for_commodity(
        self,
        commodity_id: int,
    ) -> List[Dict[str, Any]]:
        """Return all markets associated with a commodity."""
        payload = self._get(
            f"/list-comm/{int(commodity_id)}"
        )

        if not isinstance(payload, dict):
            raise AgmarknetCatalogError(
                "Unexpected /list-comm response"
            )

        data = payload.get("data")

        if not isinstance(data, list):
            raise AgmarknetCatalogError(
                "Missing list-comm data array"
            )

        return data