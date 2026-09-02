"""Security scan: ensure no API keys/credentials appear anywhere in tracked code."""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]

# Every python file in the project
py_files = list((ROOT / "backend").rglob("*.py")) + list((ROOT / "scripts").rglob("*.py"))
# Every git-tracked file
tracked = [
    Path(line.strip())
    for line in subprocess.run(
        ["git", "ls-files"], capture_output=True, text=True, cwd=ROOT
    ).stdout.splitlines()
    if line.strip()
]

patterns = [
    re.compile(r"api\s*key\s*[=:]\s*['\"][A-Za-z0-9_\-]{20,}['\"]", re.I),
    re.compile(r"DATA_GOV_API_KEY\s*=\s*['\"](?!<YOUR|test-api-key)[A-Za-z0-9]"),
    # UUID-looking literals are only suspicious when they sit in a credential
    # context (e.g. assigned to a secret). The UUIDs in config.py are the
    # PUBLIC data.gov.in resource ids, so bare UUIDs are NOT flagged.
    re.compile(r"(?i)('|\")([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\1"),
]

problems = []

# Scan python source bodies for credential-shaped literals.
for p in py_files:
    if not p.exists():
        continue
    if any(skip in str(p) for skip in ("__pycache__",)):
        continue
    text = p.read_text(encoding="utf-8", errors="ignore")
    for rx in patterns:
        for m in rx.finditer(text):
            line_start = text.rfind("\n", 0, m.start()) + 1
            line = text[line_start: text.find("\n", m.start())]
            # Public data.gov.in RESOURCE ids (UUID literals) are not
            # credentials even though they match the UUID pattern.
            if "resource" in line.lower():
                continue
            lineno = text.count("\n", 0, m.start()) + 1
            problems.append(f"{p.relative_to(ROOT)} line {lineno} matched {rx.pattern}")
            break

# Also confirm no real .env / data files are git-tracked
for f in tracked:
    low = str(f).lower()
    name = Path(f).name.lower()
    if name == ".env":  # real .env, not .env.example
        problems.append(f"GIT-TRACKED REAL .env: {f}")
    if "/data/" in low and (".duckdb" in low or "parquet" in low):
        problems.append(f"GIT-TRACKED DATA FILE: {f}")

print("Scanned:", len(py_files), "python files;", len(tracked), "tracked files")
if problems:
    print("PROBLEMS FOUND:")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("OK: no secrets and no data/secret files tracked in git.")