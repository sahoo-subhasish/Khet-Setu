# Debugging & Live-Check Scripts

These are MANUAL diagnostic tools, not automated tests. They are kept out of
`tests/` so `unittest discover` never runs them.

| Script | Purpose | Network? |
|---|---|---|
| `debug_ceda.py` | Inspects DB coverage per source and probes the raw CEDA Agmarknet API responses. | YES (live API) |
| `probe_fields.py` | Probes the raw data.gov.in response to verify field names (esp. arrivals). | YES (live API, needs key) |
| `live_check.py` | End-to-end live verification of both sources + DuckDB storage; writes `live_check_output.txt`. | YES (live API) |
| `probe_ceda.py` | Live probe of CEDA `/states`, `/commodities`, `/prices`, `/quantities` shapes and coverage. | YES (CEDA only) |
| `probe_ceda2.py` | Boundary probe of CEDA date coverage and `/quantities` field names. | YES (CEDA only) |
| `probe_ceda3.py` | Paced (rate-limit-aware) boundary probe of the CEDA archive's end/start dates. | YES (CEDA only) |
| `probe_agmarknet_bundle.py` | Extracts API endpoints/params from the official Agmarknet 2.0 SPA bundle. | YES (static asset) |
| `probe_agmarknet_report.py` | Probes the official AGMARKNET `/daily-price-arrival/report` API (captcha-gated). | YES (official API) |
| `investigate_db.py` | Local DuckDB-only analysis: per-source coverage, arrival quantity, modal provenance. | NO |
| `check_filters.py` | Local DuckDB-only analysis of which commodity/state filters were used historically. | NO |
| `check_migration.py` | Verifies DuckDB schema/migration state. | NO |
| `current_state.py` | Prints the current DB/data/model state summary. | NO |
| `rebuild_parquet.py` | Rebuilds the Parquet export from the DuckDB store. | NO |
| `scan_secrets.py` | Scans the working tree / git index for tracked secrets or data files. | NO |
| `verify_incremental.py` | Verifies incremental storage/export idempotency. | NO |

Notes:
- `probe_fields.py` and `live_check.py` require `DATA_GOV_API_KEY` to be set in
  the environment (see `../.env.example`). They never print the key.
- Generated `*_output.txt` / `probe_err.txt` files are throwaway artifacts and
  are git-ignored; delete/re-run freely.
- Automated, deterministic unit tests live in `../tests/` and never hit the
  network.
