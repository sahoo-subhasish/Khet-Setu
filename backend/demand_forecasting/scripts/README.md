# Debugging & Live-Check Scripts

These are MANUAL diagnostic tools, not automated tests. They are kept out of
`tests/` so `unittest discover` never runs them.

| Script | Purpose | Network? |
|---|---|---|
| `debug_ceda.py` | Inspects DB coverage per source and probes the raw CEDA Agmarknet API responses. | YES (live API) |
| `probe_fields.py` | Probes the raw data.gov.in response to verify field names (esp. arrivals). | YES (live API) |
| `live_check.py` | End-to-end live verification of both sources + DuckDB storage; writes `live_check_output.txt`. | YES (live API) |

Notes:
- `probe_fields.py` and `live_check.py` require `DATA_GOV_API_KEY` to be set in
  the environment (see `../.env.example`). They never print the key.
- Generated `*_output.txt` / `probe_err.txt` files are throwaway artifacts and
  are git-ignored; delete/re-run freely.
- Automated, deterministic unit tests live in `../tests/` and never hit the
  network.
