"""
Data validation, cleaning, and normalization for agricultural market data.

Pipeline position (see collector.py):

    RAW SOURCE -> PARSE -> NORMALIZE/CANONICALIZE -> VALIDATE -> DEDUPLICATE -> STORE

`validate_and_clean_record` performs the PARSE + NORMALIZE/CANONICALIZE +
VALIDATE steps for a single raw record:
- text fields are cleaned and canonicalized (via `MandiCanonicalizer`),
- the ORIGINAL source spellings are preserved on the record's `raw_*` fields
  for provenance/debugging,
- price consistency (min <= modal <= max) is enforced,
- missing modal prices are NEVER fabricated -- they stay None and are marked
  `modal_price_type="missing"` (see canonical.clean_and_standardize_dataframe
  for the explicitly-labelled imputation step used in the forecasting dataset).
"""

import re
import logging
from datetime import datetime
from typing import Optional, Tuple, Any, Dict
from .models import MandiRecord
from .canonical import MandiCanonicalizer

logger = logging.getLogger(__name__)


class MandiDataValidator:
    """Validates and normalizes market price and arrival records."""

    @staticmethod
    def _raw_str(value: Any) -> Optional[str]:
        """Normalizes an original source value to a string for provenance fields."""
        if value is None:
            return None
        s = str(value).strip()
        return s if s else None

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
        # Capture the ORIGINAL source values (before any cleaning) so the
        # raw_* provenance fields reflect exactly what the source sent.
        raw_state_val = (
            raw_record.get("state")
            or raw_record.get("state_name")
            or raw_record.get("State")
        )
        raw_district_val = (
            raw_record.get("district")
            or raw_record.get("district_name")
            or raw_record.get("District")
        )
        raw_market_val = (
            raw_record.get("market")
            or raw_record.get("market_name")
            or raw_record.get("Market")
            or raw_record.get("apmc")
        )
        raw_commodity_val = (
            raw_record.get("commodity")
            or raw_record.get("cmdty")
            or raw_record.get("commodity_name")
            or raw_record.get("Commodity")
        )
        raw_variety_val = (
            raw_record.get("variety")
            or raw_record.get("Variety")
            or raw_record.get("variety_name")
        )

        state = cls.clean_text(raw_state_val)
        district = cls.clean_text(raw_district_val)
        market = cls.clean_text(raw_market_val)
        commodity = cls.clean_text(raw_commodity_val)
        variety = cls.clean_text(raw_variety_val, default="Standard")
        grade = cls.clean_text(
            raw_record.get("grade") or raw_record.get("Grade"), default="FAQ"
        )

        # NORMALIZE/CANONICALIZE: consistent names for the canonical dataset.
        # The original source spellings are kept on the raw_* fields so that
        # provenance/debugging information is never destroyed.
        canonical_state = MandiCanonicalizer.canonicalize_state(state)
        canonical_market = MandiCanonicalizer.canonicalize_market(market)
        canonical_commodity = MandiCanonicalizer.canonicalize_commodity(commodity)
        canonical_variety = MandiCanonicalizer.canonicalize_variety(variety)
        # Grade is canonicalized too (FAQ/Local spellings collapse to a single
        # canonical form) so 'FAQ' never becomes 'Faq' in stored data.
        canonical_grade = MandiCanonicalizer.canonicalize_grade(grade)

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

        # modal_price_type distinguishes source-reported values from missing
        # ones. Historical behavior imputed (min+max)/2 here and stored the
        # midpoint as if the source had reported it, which silently corrupts
        # the forecasting dataset. The modal price is now left as None; the
        # canonicalization layer may impute it explicitly and label it
        # "imputed" (never "reported").
        modal_price_type = "reported" if p_modal is not None else "missing"

        if p_modal is not None:
            if p_min is not None and p_modal < p_min:
                # Modal price lower than min
                p_min = min(p_min, p_modal)
                is_anomalous = True
            if p_max is not None and p_modal > p_max:
                # Modal price higher than max
                p_max = max(p_max, p_modal)
                is_anomalous = True

        # Discard records with no commodity or no prices AND no arrival quantity
        if commodity == "Unknown" or (
            p_min is None and p_modal is None and p_max is None and qty is None
        ):
            return None, True

        record = MandiRecord(
            arrival_date=parsed_date,
            state=canonical_state,
            district=district,
            market=canonical_market,
            commodity=canonical_commodity,
            variety=canonical_variety,
            grade=canonical_grade,
            min_price=p_min,
            modal_price=p_modal,
            max_price=p_max,
            modal_price_type=modal_price_type,
            arrival_quantity=qty,
            price_unit="Rs/Quintal",
            # The unit is only asserted when an arrival quantity was actually
            # parsed. AGMARKNET-direct arrival quantities use the
            # canonical mandi quantity convention: Metric Tonnes.
            # (verified 2026-08); "Tonnes" is the AGMARKNET convention for arrival quantity.
            quantity_unit="Tonnes" if qty is not None else None,
            source=source,
            raw_state=cls._raw_str(raw_state_val),
            raw_district=cls._raw_str(raw_district_val),
            raw_market=cls._raw_str(raw_market_val),
            raw_commodity=cls._raw_str(raw_commodity_val),
            raw_variety=cls._raw_str(raw_variety_val),
            raw_metadata={"raw_keys": list(raw_record.keys())},
        )
        return record, is_anomalous

