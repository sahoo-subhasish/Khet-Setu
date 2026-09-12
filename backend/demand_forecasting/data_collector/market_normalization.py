from __future__ import annotations

import re
from typing import Optional

_MARKET_ADMIN_SUFFIX_RE = re.compile(
    r"\s+\(?(?:APMC|Apmc|Market|Mandi|Mkt|Yard|Sub\s*yard|"
    r"Uzhavar\s*Sandhai)\)?\b",
    re.IGNORECASE,
)


def normalize_market_name(name: Optional[str]) -> str:
    """
    Normalize market names for identity matching.

    Example:
        Pune(Pimpri) Apmc -> pune pimpri
        Pune(Pimpri)      -> pune pimpri
    """
    if not name:
        return ""

    s = str(name).strip()
    s = _MARKET_ADMIN_SUFFIX_RE.sub(" ", s)
    s = re.sub(r"[()]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()

    return s.lower()