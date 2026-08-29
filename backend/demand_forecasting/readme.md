# Khet-Setu Mandi Price & Arrival Data Collector

A high-performance Python data collection system for retrieving daily minimum, modal, and maximum wholesale prices and arrival quantities for agricultural crops across Indian markets (mandis).

## Data Sources

1. **Data.gov.in (OGD Platform India)**
   - Live daily market prices & arrivals from APMC mandis across India.
   - Resource ID: `9ef84268-d588-465a-a308-a864a43d0070`
   - Authentication: API Key via the `DATA_GOV_API_KEY` environment variable (or `--api-key` style export). See `.env.example`.
   - **The API key that was previously hardcoded in `config.py` is compromised — revoke it** and use a freshly generated one.

2. **Ashoka CEDA Agmarknet Archive (`agmarknet.ceda.ashoka.edu.in`)**
   - Deep historical daily wholesale prices (`p_min`, `p_modal`, `p_max`) and arrivals (`qty`) from 2000 to present.
   - Handles automatic rate limiting (`429` with `retry-after` header and backoff).

## Storage & Provenance

- **DuckDB** (`backend/demand_forecasting/data/mandi_data.duckdb`) is the **canonical, queryable local database** — the single source of truth. Fast analytical SQL with a primary key on the canonical identity
  `(arrival_date, state, district, market, commodity, variety, grade, source)` and `INSERT OR REPLACE` for idempotent ingestion.
  - `grade` is part of the identity: markets can report multiple grades (FAQ/Local/...) per commodity/variety/day; without it, one grade silently overwrote the other.
  - `source` stays in the identity so data.gov.in and Agmarknet-CEDA records coexist with their provenance.
- **Parquet** (`backend/demand_forecasting/data/parquet/`) is a **derived analytical/export/archive format**, partitioned by `commodity` and `year` (`commodity={c}/year={y}/data.parquet`, Snappy). Incremental exports merge new rows into touched partitions only (existing partitions are never overwritten wholesale), and the whole export can be regenerated at any time with `StorageEngine.rebuild_parquet_from_db()`.
- **Provenance**: every record carries `source`, `retrieved_at`, `modal_price_type` (`reported` / `missing` / `imputed`) and the original pre-canonicalization spellings in `state_raw`, `district_raw`, `market_raw`, `commodity_raw`, `variety_raw`. Job metadata is recorded in `collection_audit_log`.

### Modal price integrity

Missing modal prices are **never fabricated**. The old pipeline stored `(min+max)/2` as if source-reported; now:
- `modal_price_type="reported"` — value came from the source,
- `modal_price_type="missing"` — source did not report it (`modal_price` is NULL),
- `modal_price_type="imputed"` — estimated in the canonical `daily_mandi_prices_clean` table only, always explicitly labelled.

## Ingestion Pipeline

```
RAW SOURCE -> PARSE -> NORMALIZE/CANONICALIZE -> VALIDATE -> DEDUPLICATE -> STORE
```

Implemented across `client_*.py` (fetch), `validator.py` (parse + canonicalize + validate), `storage.py` (dedupe + store). The `clean` CLI command additionally produces the forecasting-ready `daily_mandi_prices_clean` table with causal (leakage-free) outlier flags — see `diagnostics.py` for exploratory-only full-series statistics.

## Setup

```bash
pip install -r backend/demand_forecasting/requirements.txt
# Windows (PowerShell):
$env:DATA_GOV_API_KEY = "your_key_here"
# Linux/macOS:
export DATA_GOV_API_KEY=your_key_here
```

## Quick Start CLI Commands

Run from the repository root:

### 1. Fetch Latest Live Mandi Data
```bash
# Fetch latest prices across India (500 records)
python -m backend.demand_forecasting.data_collector.cli fetch-latest --limit 500

# Fetch latest prices for a specific crop
python -m backend.demand_forecasting.data_collector.cli fetch-latest --commodity "Tomato" --limit 200
```

### 2. Fetch Historical Mandi Data
```bash
python -m backend.demand_forecasting.data_collector.cli fetch --commodity "Onion" --state "Maharashtra" --start-date 2023-01-01 --end-date 2023-01-31 --source ceda
```

### 3. Check Storage Statistics
```bash
python -m backend.demand_forecasting.data_collector.cli stats
```

### 4. Query Stored Prices from DuckDB
```bash
python -m backend.demand_forecasting.data_collector.cli query --commodity "Onion" --limit 20
python -m backend.demand_forecasting.data_collector.cli query --state "Maharashtra" --start-date 2023-01-01 --end-date 2023-01-05
```

### 5. Diagnostics & Cleaning
```bash
# Time-series suitability diagnostics (exploratory)
python -m backend.demand_forecasting.data_collector.cli diagnose --commodity "Onion"

# Build the canonical forecasting table (canonicalized, causally outlier-flagged)
python -m backend.demand_forecasting.data_collector.cli clean
```

## Running Unit Tests

```bash
python -m unittest discover backend/demand_forecasting/tests -v
```

All tests are deterministic and use mocked HTTP responses — no live API calls.

Manual/live debugging tools live in `backend/demand_forecasting/scripts/` (see its README); they are never run by the test discovery.
