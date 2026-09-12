# Forecasting & AGMARKNET Diagnostic Scripts

These are manual utilities. They are not part of the automated test suite and
are not required for normal forecasting-service operation.

## AGMARKNET inspection

| Script | Purpose | Network |
|---|---|---|
| `probe_agmarknet_bundle.py` | Inspect the official AGMARKNET SPA bundle for API endpoints and request parameters. | Yes |
| `probe_agmarknet_report.py` | Probe the official AGMARKNET daily price/arrival report endpoint. | Yes |
| `probe_agmarknet_catalog.py` | Probe AGMARKNET catalog metadata and scope resolution. | Yes |
| `probe_agmarknet_catalog_api.py` | Validate live AGMARKNET catalog API resolution for a concrete series. | Yes |

## Data / export utilities

| Script | Purpose | Network |
|---|---|---|
| `current_state.py` | Inspect the current canonical DuckDB state and recent ingestion coverage. | No |
| `rebuild_parquet.py` | Rebuild the derived Parquet export from canonical DuckDB. | No |
| `scan_secrets.py` | Scan source/tracked files for credential-shaped literals and accidentally tracked local data. | No |

## Price-model experiments

| Script | Purpose | Network |
|---|---|---|
| `run_price_experiment.py` | Run the AGMARKNET-direct historical price-window experiment. | No |
| `analyze_price_baselines.py` | Analyze generated price-baseline experiment results. | No |
| `compare_price_arrival_features.py` | Compare price-model variants with and without arrival features. | No |
| `price_rolling_backtest.py` | Run rolling historical price-model evaluation. | No |
| `search_price_baseline_windows.py` | Compare causal moving-average windows. | No |

## Production pressure model

| Script | Purpose | Network |
|---|---|---|
| `train_agmarknet_production_models.py` | Train and refresh market-scoped Market Demand Pressure models from AGMARKNET-direct data only. | No |

Generated reports and local data remain under `data/` and are not required for
the automated Python test suite.

Automated tests live in `../tests/` and use local/mocked data rather than live
government API calls.