"""
Data models and schemas for Mandi Price and Arrival records.
"""

from dataclasses import dataclass, field, asdict
from datetime import date, datetime, timezone
from typing import Optional, Dict, Any, List


@dataclass
class MandiRecord:
    arrival_date: str  # YYYY-MM-DD
    state: str
    district: str
    market: str
    commodity: str
    variety: str = "Standard"
    grade: str = "FAQ"
    min_price: Optional[float] = None       # Rs per Quintal
    modal_price: Optional[float] = None     # Rs per Quintal
    max_price: Optional[float] = None       # Rs per Quintal
    arrival_quantity: Optional[float] = None # in Tonnes or Quintals
    price_unit: str = "Rs/Quintal"
    quantity_unit: str = "Tonnes"
    source: str = "Agmarknet"
    retrieved_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    raw_metadata: Optional[Dict[str, Any]] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @property
    def composite_key(self) -> str:
        return f"{self.arrival_date}_{self.state}_{self.district}_{self.market}_{self.commodity}_{self.variety}_{self.source}"


@dataclass
class CollectionFilter:
    commodity: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    market: Optional[str] = None
    start_date: Optional[str] = None  # YYYY-MM-DD
    end_date: Optional[str] = None    # YYYY-MM-DD
    source: str = "all"               # "ceda", "datagov", or "all"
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

