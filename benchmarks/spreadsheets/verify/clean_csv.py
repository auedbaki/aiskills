import csv, datetime, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, header_map, fail

rows = []
with open("messy.csv", encoding="utf-8") as f:
    r = csv.reader(f)
    next(r)
    for raw in r:
        vals = [v.strip() for v in raw]
        if not any(vals):
            continue
        d, c, a = vals
        rows.append((datetime.date.fromisoformat(d), c, float(a.replace("₹", "").replace(",", ""))))
expected = sorted(set(rows), key=lambda x: (x[0], x[1]))

wb, _ = load("clean.xlsx")
ws = sheet(wb, "Clean")
h = header_map(ws)
for k in ("date", "customer", "amount"):
    if k not in h:
        fail(f"missing header {k}: {list(h)}")
got = []
for r in range(2, ws.max_row + 1):
    d, c, a = (ws.cell(r, h[k]).value for k in ("date", "customer", "amount"))
    if d is None and c is None and a is None:
        continue
    if not isinstance(d, (datetime.date, datetime.datetime)):
        fail(f"row {r}: date is {type(d).__name__}, not a date")
    if not isinstance(a, (int, float)):
        fail(f"row {r}: amount is {type(a).__name__}, not a number")
    got.append((d.date() if isinstance(d, datetime.datetime) else d, str(c).strip(), float(a)))
if len(got) != len(expected):
    fail(f"{len(got)} rows, expected {len(expected)}")
if [g[0] for g in got] != sorted(g[0] for g in got):
    fail("not sorted by date")
if sorted(got, key=lambda x: (x[0], x[1])) != expected:
    fail(f"rows differ: {got} vs {expected}")
print("ok")
