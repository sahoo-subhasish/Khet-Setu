"""Storage integration: canonical AGMARKNET CSV -> existing DuckDB layer.

Reuses the EXISTING storage conventions:
- canonical identity (arrival_date, state, district, market, commodity,
  variety, grade, source) via StorageEngine.save_records (INSERT OR REPLACE
  upsert) -> repeated imports are idempotent (no duplicate rows, no CEDA
  impact: source='Agmarknet-direct' keeps identities disjoint).
- provenance: source='Agmarknet-direct', raw_* spellings preserved,
  quantity unit Metric Tonnes, price unit Rs/Quintal.

No AGMARKNET API calls here -- the local CSV is the source of truth.
"""

from __future__ import annotations

import logging
from typing import Dict, List, Optional

import pandas as pd

from .agmarknet_csv import canonical_daily_series
from .models import MandiRecord
from .storage import StorageEngine

logger = logging.getLogger(__name__)

SOURCE = "Agmarknet-direct"


def records_from_canonical(canonical: pd.DataFrame) -> List[MandiRecord]:
    """Convert canonical AGMARKNET rows into storage-ready MandiRecords."""
    records: List[MandiRecord] = []
    for r in canonical.to_dict("records"):
        records.append(MandiRecord(
            arrival_date=str(r["arrival_date"]),
            state=str(r["state"]),
            district=str(r["district"]),
            market=str(r["market"]),
            commodity=str(r["commodity"]),
            variety=str(r["variety"] or "Standard"),
            grade="FAQ",  # CSV is variety-level; grade not reported by source
            min_price=r["min_price"],
            modal_price=r["modal_price"],
            max_price=r["max_price"],
            arrival_quantity=r["arrival_quantity"],
            price_unit=str(r.get("price_unit") or "Rs/Quintal"),
            quantity_unit=str(r.get("quantity_unit") or "Metric Tonnes"),
            source=SOURCE,
            modal_price_type="reported",
            raw_state=str(r["state"]),
            raw_district=str(r["district"]),
            raw_market=str(r["market"]),
            raw_commodity=str(r["commodity"]),
            raw_variety=str(r["variety"] or "Standard"),
        ))
    return records


def import_agmarknet_csv(csv_path: str,
                         storage: Optional[StorageEngine] = None,
                         export_parquet: bool = True) -> Dict:
    """Import the local AGMARKNET CSV into the existing DuckDB layer.

    Idempotent: canonical identity upsert collapses repeated imports.
    Returns {"n_canonical", "n_saved", "n_readback"}.
    """
    canonical = canonical_daily_series(csv_path)
    records = records_from_canonical(canonical)
    engine = storage or StorageEngine()
    n_saved = engine.save_records(records, export_parquet=export_parquet)
    n_readback = engine.query_prices(
        commodity="Onion", market="Pune(Pimpri)", source=SOURCE,
        start_date=str(canonical["arrival_date"].min()),
        end_date=str(canonical["arrival_date"].max()),
    ).shape[0] if hasattr(engine, "query_prices") else -1
    logger.info("AGMARKNET import: %d canonical rows, %d saved, %d readback",
                len(canonical), n_saved, n_readback)
    return {"n_canonical": len(canonical), "n_saved": n_saved,
            "n_readback": n_readback}
