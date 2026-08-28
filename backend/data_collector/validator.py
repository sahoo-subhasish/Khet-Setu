"""
Data validation, cleaning, and normalization for agricultural market data.
"""

import re
import logging
from datetime import datetime
from typing import Optional, Tuple, Any, Dict
from .models import MandiRecord

logger = logging.getLogger(__name__)


class MandiDataValidator:
    """Validates and normalizes market price and arrival records."""

    @staticmethod
    def clean_text(text: Optional[str], default: str = "Unknown") -> str:
        if text is None:
            return default
        cleaned = str(text).strip()
        if not cleaned or cleaned.upper() in ["NA", "N/A", "NULL", "NONE", "-", "--SELECT--"]:
            return default
        # Replace multiple spaces
        cleaned = re.sub(r"\s+", " ", cleaned)
        return cleaned.title()

    @staticmethod
    def parse_date(date_val: Any) -> Optional[str]:
        """Normalizes date string to YYYY-MM-DD format."""
        if not date_val:
            return None
        date_str = str(date_val).strip()
        
        # Common date formats from Indian government portals
        formats = [
            "%Y-%m-%d",
            "%d/%m/%Y",
            "%d-%m-%Y",
            "%Y/%m/%d",
            "%d-%b-%Y",
            "%d %b %Y",
            "%d-%B-%Y",
            "%Y%m%d",
        ]
        
        for fmt in formats:
            try:
                dt = datetime.strptime(date_str, fmt)
                return dt.strftime("%Y-%m-%d")
            except ValueError:
                continue
                
        # If timestamp string (e.g. 2026-08-28T00:00:00)
        try:
            head = date_str.split("T")[0]
            dt = datetime.strptime(head, "%Y-%m-%d")
            return dt.strftime("%Y-%m-%d")
        except Exception:
            pass

        logger.debug(f"Could not parse date: {date_val}")
        return None

    @staticmethod
    def parse_float(val: Any) -> Optional[float]:
        """Parses float value, handling strings with currency symbols, commas, or empty placeholders."""
        if val is None:
            return None
        if isinstance(val, (int, float)):
            return float(val) if val >= 0 else None
        
        s = str(val).strip()
        if s.upper() in ["NA", "N/A", "NULL", "NONE", "-", "", "NR", "0.00", "0"]:
            return None
        
        # Find first number sequence like 1,450.50 or 2500
        # Remove commas first
        s_no_commas = s.replace(",", "")
        match = re.search(r"(\d+(?:\.\d+)?)", s_no_commas)
        if match:
            try:
                parsed = float(match.group(1))
                return parsed if parsed > 0 else None
            except ValueError:
                return None
        return None

    @classmethod
    def validate_and_clean_record(
        cls,
        raw_record: Dict[str, Any],
        source: str = "Agmarknet",
    ) -> Tuple[Optional[MandiRecord], bool]:
        """
        Validates raw dict, normalizes fields, enforces price consistency,
        and returns (MandiRecord, is_anomalous).
        """
        # Determine date
        raw_date = (
            raw_record.get("arrival_date")
            or raw_record.get("t")
            or raw_record.get("date")
            or raw_record.get("Arrival_Date")
        )
        parsed_date = cls.parse_date(raw_date)
        if not parsed_date:
            return None, True

        # Clean categorical text
        state = cls.clean_text(
            raw_record.get("state")
            or raw_record.get("state_name")
            or raw_record.get("State")
        )
        district = cls.clean_text(
            raw_record.get("district")
            or raw_record.get("district_name")
            or raw_record.get("District")
        )
        market = cls.clean_text(
            raw_record.get("market")
            or raw_record.get("market_name")
            or raw_record.get("Market")
            or raw_record.get("apmc")
        )
        commodity = cls.clean_text(
            raw_record.get("commodity")
            or raw_record.get("cmdty")
            or raw_record.get("commodity_name")
            or raw_record.get("Commodity")
        )
        variety = cls.clean_text(
            raw_record.get("variety")
            or raw_record.get("Variety")
            or raw_record.get("variety_name"),
            default="Standard",
        )
        grade = cls.clean_text(
            raw_record.get("grade") or raw_record.get("Grade"), default="FAQ"
        )

        # Parse prices
        p_min = cls.parse_float(
            raw_record.get("min_price")
            or raw_record.get("p_min")
            or raw_record.get("Min_Price")
        )
        p_modal = cls.parse_float(
            raw_record.get("modal_price")
            or raw_record.get("p_modal")
            or raw_record.get("Modal_Price")
        )
        p_max = cls.parse_float(
            raw_record.get("max_price")
            or raw_record.get("p_max")
            or raw_record.get("Max_Price")
        )

        # Parse arrival quantity
        qty = cls.parse_float(
            raw_record.get("arrival_quantity")
            or raw_record.get("qty")
            or raw_record.get("Arrivals")
            or raw_record.get("arrival")
        )

        # Price sanity check
        is_anomalous = False
        if p_min is not None and p_max is not None:
            if p_min > p_max:
                # Transposed min and max
                p_min, p_max = p_max, p_min
                is_anomalous = True

        if p_modal is not None:
            if p_min is not None and p_modal < p_min:
                # Modal price lower than min
                p_min = min(p_min, p_modal)
                is_anomalous = True
            if p_max is not None and p_modal > p_max:
                # Modal price higher than max
                p_max = max(p_max, p_modal)
                is_anomalous = True
        elif p_min is not None and p_max is not None:
            # Impute modal price as midpoint if missing
            p_modal = round((p_min + p_max) / 2.0, 2)

        # Discard records with no commodity or no prices AND no arrival quantity
        if commodity == "Unknown" or (
            p_min is None and p_modal is None and p_max is None and qty is None
        ):
            return None, True

        record = MandiRecord(
            arrival_date=parsed_date,
            state=state,
            district=district,
            market=market,
            commodity=commodity,
            variety=variety,
            grade=grade,
            min_price=p_min,
            modal_price=p_modal,
            max_price=p_max,
            arrival_quantity=qty,
            price_unit="Rs/Quintal",
            quantity_unit="Tonnes",
            source=source,
            raw_metadata={"raw_keys": list(raw_record.keys())},
        )
        return record, is_anomalous

