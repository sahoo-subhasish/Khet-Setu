"""Configuration for production AGMARKNET refresh targets.

The refresh list stores only human-readable series selections. AGMARKNET IDs
are resolved dynamically from the official catalog at runtime, so adding a
new commodity/market does not require source-code changes or hard-coded IDs.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional


DEFAULT_REFRESH_CONFIG_PATH = (
    Path(__file__).resolve().with_name("refresh_targets.json")
)


@dataclass(frozen=True)
class RefreshTarget:
    """One configured AGMARKNET series to refresh."""

    name: str
    commodity: str
    state: str
    district: str
    market: str
    enabled: bool = True

    def as_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "commodity": self.commodity,
            "state": self.state,
            "district": self.district,
            "market": self.market,
            "enabled": self.enabled,
        }


def load_refresh_targets(
    path: Optional[Path | str] = None,
) -> List[RefreshTarget]:
    """Load enabled refresh targets from a JSON configuration file."""
    config_path = Path(path or DEFAULT_REFRESH_CONFIG_PATH)

    try:
        payload = json.loads(config_path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise ValueError(
            f"Refresh configuration file not found: {config_path}"
        ) from exc
    except json.JSONDecodeError as exc:
        raise ValueError(
            f"Invalid refresh configuration JSON: {config_path}: {exc}"
        ) from exc

    if not isinstance(payload, dict):
        raise ValueError("Refresh configuration must be a JSON object.")

    raw_targets = payload.get("targets")
    if not isinstance(raw_targets, list) or not raw_targets:
        raise ValueError(
            "Refresh configuration must contain a non-empty 'targets' list."
        )

    targets: List[RefreshTarget] = []
    names = set()

    required = (
        "name",
        "commodity",
        "state",
        "district",
        "market",
    )

    for index, item in enumerate(raw_targets, start=1):
        if not isinstance(item, dict):
            raise ValueError(
                f"Refresh target #{index} must be a JSON object."
            )

        missing = [key for key in required if not str(item.get(key, "")).strip()]
        if missing:
            raise ValueError(
                f"Refresh target #{index} is missing required fields: "
                f"{', '.join(missing)}"
            )

        name = str(item["name"]).strip()
        if name in names:
            raise ValueError(
                f"Duplicate refresh target name: {name!r}"
            )

        names.add(name)

        targets.append(
            RefreshTarget(
                name=name,
                commodity=str(item["commodity"]).strip(),
                state=str(item["state"]).strip(),
                district=str(item["district"]).strip(),
                market=str(item["market"]).strip(),
                enabled=bool(item.get("enabled", True)),
            )
        )

    enabled_targets = [target for target in targets if target.enabled]

    if not enabled_targets:
        raise ValueError(
            "Refresh configuration contains no enabled targets."
        )

    return enabled_targets
