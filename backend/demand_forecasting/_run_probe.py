"""Throwaway detached runner for the second-benchmark probe.

Reads CEDA_API_KEY from the environment (never hard-coded). Redirects
stdout/stderr to _probe.log (line-buffered) so the process can run detached
and survive the 30s tool cap. State persists to _second_benchmark_probe.json
after every step, so interrupted runs resume. Delete this file after use.
"""
import os
import sys

if not os.environ.get("CEDA_API_KEY", "").strip():
    sys.exit("CEDA_API_KEY is not set in the environment.")

_log = open("_probe.log", "a", buffering=1, encoding="utf-8")
sys.stdout = _log
sys.stderr = _log

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _probe_second_benchmark as p

sys.exit(p.run())
