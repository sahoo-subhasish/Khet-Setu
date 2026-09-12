"""
Data models and schemas for Mandi Price and Arrival records.
"""

from dataclasses import dataclass, field, asdict
from datetime import date, datetime, timezone
from typing import Optional, Dict, Any, List


@dataclass
class MandiRecord:
    """
    A single validated mandi price/arrival observation.

    Identity notes (see storage.py for the full reasoning):
    - A canonical market-price observation is identified by
      (arrival_date, state, district, market, commodity, variety, grade, source).
      `grade` was added to the identity because the same market can report e.g.
      "FAQ" and "Local" grade prices for the same commodity/variety/day; without
      grade in the key, one silently overwrote the other.
    - `raw_*` fields preserve the original source spellings for
      provenance/debugging while the main fields carry canonical values.
    - `modal_price_type` distinguishes:
        "reported" -- modal price as reported by the source
        "missing"  -- source did not report a modal price (modal_price is None)
        "imputed"  -- estimated downstream (never presented as source-reported)
    """

    arrival_date: str  # YYYY-MM-DD
    state: str
    district: str
    market: str
    commodity: str
    variety: str = "Standard"
    grade: str = "FAQ"
    min_price: Optional[float] = None       # Rs per Quintal
    modal_price: Optional[float] = None     # Rs per Quintal (None = not reported)
    max_price: Optional[float] = None       # Rs per Quintal
    arrival_quantity: Optional[float] = None # in Tonnes or Quintals
    price_unit: str = "Rs/Quintal"
    # Claimed only when a real arrival value is attached (the production
    # validator sets it to None when the source carried no quantity; directly
    # constructed records default the same way so an empty unit is never
    # fabricated alongside a missing quantity).
    quantity_unit: Optional[str] = None
    source: str = "Agmarknet"
    modal_price_type: str = "reported"      # "reported" | "missing" | "imputed"
    retrieved_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    # Original (pre-canonicalization) source values for provenance/debugging.
    raw_state: Optional[str] = None
    raw_district: Optional[str] = None
    raw_market: Optional[str] = None
    raw_commodity: Optional[str] = None
    raw_variety: Optional[str] = None
    raw_metadata: Optional[Dict[str, Any]] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @property
    def composite_key(self) -> str:
        return (
            f"{self.arrival_date}_{self.state}_{self.district}_{self.market}_"
            f"{self.commodity}_{self.variety}_{self.grade}_{self.source}"
        )


@dataclass
class CollectionFilter:
    """
    Collection request for the AGMARKNET-direct pipeline.

    Required for AGMARKNET-direct historical collection:

        commodity
        state
        district
        market
        start_date
        end_date
    """
    commodity: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    market: Optional[str] = None
    start_date: Optional[str] = None  # YYYY-MM-DD
    end_date: Optional[str] = None    # YYYY-MM-DD
    source: str = "agmarknet-direct" 
    limit: Optional[int] = None       # Max records to fetch


@dataclass
class CollectionResult:
    total_fetched: int = 0
    valid_records: int = 0
    anomalous_records: int = 0
    sources_used: List[str] = field(default_factory=list)
    start_time: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    end_time: Optional[str] = None
    duration_seconds: float = 0.0
    status: str = "SUCCESS"
    error_message: Optional[str] = None
    records: List[MandiRecord] = field(default_factory=list)

