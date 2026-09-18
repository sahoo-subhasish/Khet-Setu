# Khet-Setu Demand Forecasting

Production agricultural mandi forecasting for Khet-Setu.

## Data source

**AGMARKNET-direct is the sole production source.**

Data is ingested, validated, normalized, and stored canonically in:

```text
data/mandi_data.duckdb
```

Parquet under:

```text
data/parquet/
```

is a derived analytical export and can be rebuilt from DuckDB.

## Forecasts

### Modal price

Production price forecasting uses a causal trailing moving average over the
last three observed modal prices:

```text
MA3 = mean(last 3 observed modal prices)
```

MA3 is used for the 1-day, 3-day, and 7-day horizons. No trained price model
artifact is required.

### Market Demand Pressure

Market Demand Pressure (DPI) is an **estimated proxy**, not measured demand.

It is derived from AGMARKNET modal prices and arrival quantities. Arrivals
represent supply; the source does not provide traded-quantity/offtake
observations that directly measure buyer demand.

The pressure forecast uses market-scoped LightGBM artifacts:

```text
data/pressure/<market-key>/_gbt_pressure_h<h>.joblib
```

Example:

```text
data/pressure/punepimpri/
    _gbt_pressure_h1.joblib
    _gbt_pressure_h3.joblib
    _gbt_pressure_h7.joblib
```

The API explicitly exposes the DPI disclaimer and freshness information.

### Arrivals

Arrival quantities are treated as supply-side observations. Missing dates or
quantities are not interpreted as zero demand.

## Series identity

A forecasting series is identified by:

```text
commodity | state | district | market | variety | grade
```

Market names are normalized for artifact resolution, so equivalent spellings
such as `Pune(Pimpri)` and `Pune Pimpri` resolve to the same market key.

Artifacts are validated against the requested series before inference.

## Data quality and freshness

Forecast responses include source, coverage, observation dates, missing-data
information, units, freshness, and model provenance.

Production inference is source-separated and does not mix observations from
different providers.

## Production model artifacts

Current pressure artifacts are stored under:

```text
data/pressure/
```

Generated experiments and model-refresh reports may be stored under `data/`.

## CLI

The forecasting service is exposed through:

```text
forecast_service_cli.py
```

It accepts one JSON request on standard input and returns one JSON response on
standard output.

Example:

```json
{
  "commodity": "Onion",
  "state": "Maharashtra",
  "district": "Pune",
  "market": "Pune(Pimpri)",
  "horizons": [1, 3, 7]
}
```

## Incremental data refresh

Production AGMARKNET data refresh targets are configured in:

```text
data_collector/refresh_targets.json
```

The configuration stores only human-readable commodity/state/district/market
selections. AGMARKNET IDs are resolved dynamically from the official catalog,
so adding another market does not require hard-coded IDs or new updater logic.

Refresh all enabled targets (current month + previous month by default):

```bash
python -m data_collector.direct_update --all
```

Refresh one explicit series, as before:

```bash
python -m data_collector.direct_update \
  --commodity Onion \
  --state Maharashtra \
  --district Pune \
  --market "Pune(Pimpri)"
```

For the multi-series mode, one failing market/month is reported without
preventing the remaining configured series from being attempted. Dates for
rolling refresh decisions use Asia/Kolkata explicitly.

## Useful commands

Run the test suite:

```bash
python -m pytest -q backend/demand_forecasting/tests
```

Rebuild Parquet from canonical DuckDB:

```bash
python scripts/rebuild_parquet.py
```

Refresh production Market Demand Pressure artifacts:

```bash
python scripts/train_agmarknet_production_models.py
```

## Limitations

- Historical AGMARKNET coverage is sparse for some dates and markets.
- DPI is a derived market-pressure proxy, not observed buyer demand.
- Price forecasts are intentionally deterministic MA3 forecasts.
- Forecast freshness depends on the latest available AGMARKNET observation.

## Development rule

Keep the production path simple and auditable:

```text
AGMARKNET-direct
    -> canonical DuckDB
    -> validated series
    -> MA3 price forecast
    -> DPI / pressure forecast
```
