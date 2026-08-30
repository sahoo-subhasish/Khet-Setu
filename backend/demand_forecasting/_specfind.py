"""Extract the embedded OpenAPI spec from the swagger-ui-init.js page."""
import json
import re
import requests

t = requests.get(
    "https://api.ceda.ashoka.edu.in/documentation/swagger-ui-init.js", timeout=30
).text
m = re.search(r'"swaggerDoc"\s*:\s*(\{.*?\})\s*,\s*\n\s*"swaggerUrls"|\Z', t, re.S)
start = t.find('"swaggerDoc":')
spec = None
if start >= 0:
    depth = 0
    for i in range(start + len('"swaggerDoc":'), len(t)):
        c = t[i]
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                spec = json.loads(t[start + len('"swaggerDoc":'):i + 1])
                break
if spec:
    with open("_ceda_openapi.json", "w", encoding="utf-8") as f:
        json.dump(spec, f, indent=2)
    for p, ops in spec["paths"].items():
        for method, op in ops.items():
            rb = op.get("requestBody", {})
            schema = ""
            if rb:
                try:
                    schema = json.dumps(
                        rb["content"]["application/json"]["schema"])
                except Exception:
                    schema = str(rb)[:200]
            params = [(q.get("name"), q.get("in"), q.get("required"))
                      for q in op.get("parameters", [])]
            print(method.upper(), p, "params:", params)
            print("   body:", schema[:400])

