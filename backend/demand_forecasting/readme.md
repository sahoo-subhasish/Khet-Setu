# Khet-Setu Mandi Price & Arrival Data Collector

A high-performance Python data collection system for retrieving daily minimum, modal, and maximum wholesale prices and arrival quantities for agricultural crops across Indian markets (mandis).

## Data Sources

1. **Data.gov.in (OGD Platform India)**
   - Live daily market prices & arrivals from APMC mandis across India.
   - Resource ID: `9ef84268-d588-465a-a308-a864a43d0070`
   - Authentication: API Key supported via environment variable `DATA_GOV_API_KEY` or `--api-key`.

2. **Ashoka CEDA Agmarknet Archive (`agmarknet.ceda.ashoka.edu.in`)**
   - Deep historical daily wholesale prices (`p_min`, `p_modal`, `p_max`) and arrivals (`qty`) from 2000 to present.
   - Handles automatic rate limiting (`429` with `retry-after` header and backoff).

## Storage & Provenance

- **DuckDB** (`backend/data/mandi_data.duckdb`): Fast analytical SQL engine with primary keys and `INSERT OR REPLACE` for idempotent ingestion.
- **Parquet** (`backend/data/parquet/`): Partitioned by `commodity` and `year` (`commodity={commodity}/year={year}/data.parquet`) using Snappy compression.
- **Provenance Tracking**: Every record contains `source` and `retrieved_at` timestamps. Job metadata is recorded in `collection_audit_log`.

## Quick Start CLI Commands

### 1. Fetch Latest Live Mandi Data
```bash
# Fetch latest prices across India (500 records)
python -m backend.data_collector.cli fetch-latest --limit 500

# Fetch latest prices for a specific crop
python -m backend.data_collector.cli fetch-latest --commodity "Tomato" --limit 200
```

### 2. Fetch Historical Mandi Data
```bash
# Fetch historical data for Onion in Maharashtra for a date range
python -m backend.data_collector.cli fetch --commodity "Onion" --state "Maharashtra" --start-date 2023-01-01 --end-date 2023-01-31 --source ceda

# Fetch historical Wheat data for Punjab
python -m backend.data_collector.cli fetch --commodity "Wheat" --state "Punjab" --start-date 2023-04-01 --end-date 2023-04-15 --source ceda
```

### 3. Check Storage Statistics
```bash
python -m backend.data_collector.cli stats
```

### 4. Query Stored Prices from DuckDB
```bash
# Query recent Onion prices
python -m backend.data_collector.cli query --commodity "Onion" --limit 20

# Query prices by state and date
python -m backend.data_collector.cli query --state "Maharashtra" --start-date 2023-01-01 --end-date 2023-01-05
```

## Running Unit Tests

```bash
python -m unittest discover backend/tests -v
```