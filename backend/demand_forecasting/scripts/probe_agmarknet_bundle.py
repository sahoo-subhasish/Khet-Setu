"""Find the daily-price-arrival report POST parameter construction in the SPA bundle."""
import re

import requests

r = requests.get(
    "https://agmarknet.gov.in/static/js/main.8892b1ae.js",
    headers={"User-Agent": "Mozilla/5.0"},
    timeout=60,
)
js = r.text

for needle in ("fromdate", "from_date", "todate", "to_date", "language=", "queryParams"):
    print(f"\n########## contexts for {needle!r} ##########")
    positions = [m.start() for m in re.finditer(re.escape(needle), js)][:5]
    for pos in positions:
        snippet = js[max(0, pos - 320): pos + 380].replace("\n", " ")
        print("  ...", snippet, "...\n")

