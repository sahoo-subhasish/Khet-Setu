# Khet-Setu Mandi Price & Arrival Data Collector

A high-performance Python data collection system for retrieving daily minimum, modal, and maximum wholesale prices and arrival quantities for agricultural crops across Indian markets (mandis).

## Data Sources (verified 2026-08-29 by live probing)

### 1. Data.gov.in (OGD Platform India) — PRIMARY / CURRENT source

- **Resources used** (`api.data.gov.in/resource/{id}`):
  - `35985678-0d79-46b4-9ed6-6f13308a1d24` — **historical archive** (the one used for date-range
    and latest-day queries in `client_datagov.py`; ~81.4M rows).
  - `9ef84268-d588-465a-a308-a864a43d0070` — legacy "live today" feed (used as a supplement).
- **Authentication:** API key via the `DATA_GOV_API_KEY` environment variable (see `.env.example`).
- **Verified coverage in our database:** `2026-01-01 → 2026-08-29` (17,589 records). The resource
  is still being updated (2026 dates seen on every collection run).
- **Actual response fields (documented OGD keys the parser accepts):** `Arrival_Date`, `State`,
  `District`, `Market`, `Commodity`, `Variety`, `Grade`, `Min_Price`, `Modal_Price`, `Max_Price`
  (lowercase variants also accepted). Unit is **Rs/Quintal** (Agmarknet wholesale convention).
- **Arrival quantity:** **NOT present** in the price resources we use — all 17,589 stored
  data.gov.in rows have `arrival_quantity = NULL`. The parser *would* capture an `Arrivals` /
  `arrival_quantity` field if a resource provided one, but no current data.gov.in price resource
  does. See *"Arrival quantity"* below.
- **Pagination/filters:** `limit`/`offset` pagination (1,000/page) with `filters[State]`,
  `filters[District]`, `filters[Market]`, `filters[Commodity]`, `filters[Arrival_Date]`
  (verified working against the historical resource). Filter values must match the source
  spelling exactly.

### 2. Ashoka CEDA API (`https://api.ceda.ashoka.edu.in/v1`) — SECONDARY / HISTORICAL / arrivals source

- **Authentication (required):** the official CEDA API rejects unauthenticated requests. Every call
  must carry the **`CEDA_API_KEY` environment variable** as a Bearer credential
  (`Authorization: Bearer <CEDA_API_KEY>`). The key is read **only** from the environment — never
  from config files or source code — and is never logged. Missing/invalid keys raise a clear
  `CedaApiKeyError` (see `client_ceda.py`).
- **Endpoints used** (`POST`):
  - `/commodities`, `/geographies` — catalog lookups (`commodity_id`, `state_id`, `district_id`,
    `market_id`).
  - `/agmarknet/markets` — market ID/name resolution within a state (no district filter needed).
  - `/agmarknet/prices` — daily wholesale prices.
  - `/agmarknet/quantities` — daily arrival quantities (separate endpoint).
- **Actual response fields (verified):**
  - `/agmarknet/prices`: `t` (date), `cmdty`, `market_id`, `market_name`, `state_id`, `state_name`,
    `district_id`, `district_name`, `variety`, `p_min`, `p_modal`, `p_max`. **No `grade`.**
    `data_type` is ignored by the server (min/max return identical full rows).
  - `/agmarknet/quantities`: `t`, `cmdty`, `state_id`, `state`/`state_name`, `market_id`,
    `market_name`, `district_id`, `district_name`, `qty`. **No `variety`, no `grade`, no unit.**
- **Coverage (verified):** data exists **at least 2020-12-11 → 2025-10-30**. The archive
  **stops around 30 October 2025** — Nov/Dec 2025 and all of 2026 return empty payloads.
- **Rate limiting:** 40 requests/hour per key (plus aggressive `429`s with multi-minute dwell
  times on the data endpoints). The client honors `Retry-After` and backs off; plan large
  backfills with pacing.

### Recommended source strategy (with evidence)

- **Data.gov.in = primary/current** — still updated in 2026; reliable pagination; grade/variety
  detail; no arrivals.
- **CEDA = secondary/historical + the only arrival-quantity source** — covers 2020→Oct-2025,
  carries `qty` arrivals, but is frozen at Oct-2025 and lacks grade.
- Records from the two sources are **never auto-merged**: the primary key keeps `source`, so the
  same market/day from both sources coexist with full provenance (`source`, `retrieved_at`,
  `modal_price_type`, `raw_*` original spellings).

### Arrival quantity (why the CLI shows NULL for data.gov.in rows)

`arrival_quantity` is populated **only** by the CEDA `/quantities` endpoint (unit Tonnes). The
data.gov.in price resources do not publish arrivals, so every data.gov.in row legitimately has a
NULL quantity **and** a NULL `quantity_unit` (the unit is only asserted when a real quantity was
parsed — it is never fabricated next to a missing value).

```
CEDA /quantities (qty, Tonnes) ──┐
                                 ├─> join on (date, state, district, market, commodity)
CEDA /prices (p_min/p_modal/p_max)─┘  -> arrival_quantity + quantity_unit set (Tonnes)
Data.gov.in price resource (no arrivals) -> arrival_quantity stays NULL, quantity_unit NULL
```

**Official AGMARKNET (`api.agmarknet.gov.in/v1`)** also exists and exposes 605 commodities /
37 states / 4,179 markets plus a `/daily-price-arrival/report` endpoint with a real "Arrival"
report type — but that endpoint is **captcha-protected** (`TOKEN_OR_CAPTCHA_REQUIRED`), so it is
not usable programmatically without the site's captcha flow. The CEDA `/quantities` endpoint is
the practical programmatic way to obtain arrival quantities.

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
# Filter by crop / state / district / market / variety / grade / source / dates
python -m backend.demand_forecasting.data_collector.cli query --commodity "Onion" --limit 20
python -m backend.demand_forecasting.data_collector.cli query --state "Maharashtra" --market "Lasalgaon" \
  --start-date 2023-01-01 --end-date 2023-01-05 --source ceda
python -m backend.demand_forecasting.data_collector.cli query --commodity "Onion" --grade "FAQ" --source datagov
```
The query table always shows `arrival_date, commodity, state, district, market, variety, grade,
min_price, modal_price, max_price, arrival_quantity, quantity_unit, modal_price_type, source`.
`--source` accepts the friendly aliases `datagov` (data.gov.in) and `ceda` (Agmarknet-CEDA);
text filters are case-insensitive substrings.

### 5. Per-Series Data Coverage Diagnostics
```bash
# Dates observed, missing days, arrival-quantity availability, modal-price
# provenance, variety/grade counts and the sources present, per crop/market.
python -m backend.demand_forecasting.data_collector.cli coverage --commodity "Onion" --state "Maharashtra"
python -m backend.demand_forecasting.data_collector.cli coverage --commodity "Tomato" --source datagov --min-obs 30
```
Use this before deciding which crop/market series are suitable for forecasting.

### 6. Diagnostics & Cleaning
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
