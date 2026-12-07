import csv, datetime, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, is_formula, fail

exp = {}
for r in csv.DictReader(open("orders.csv")):
    m = datetime.date.fromisoformat(r["date"]).month
    exp[(r["product"], m)] = exp.get((r["product"], m), 0) + int(r["units"])
products = sorted({p for p, _ in exp})

wf, wv = load("matrix.xlsx")
sheet(wf, "Data")
mf, mv = sheet(wf, "Matrix"), sheet(wv, "Matrix")

# Header row: the row that has Jan, Feb, Mar (text like "Jan", "January", "Jan 2026", or real dates).
def month_of(v):
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.month
    if isinstance(v, str):
        for i, name in enumerate(("jan", "feb", "mar"), start=1):
            if v.strip().lower().startswith(name):
                return i
    return None

hdr = cols = None
for row in mv.iter_rows():
    found = {month_of(c.value): c.column for c in row if month_of(c.value)}
    if {1, 2, 3} <= found.keys():
        hdr, cols = row[0].row, found
        break
if not hdr:
    fail("no header row with Jan, Feb, Mar")

rows = {}
for r in range(hdr + 1, mv.max_row + 1):
    first = next((mv.cell(r, c).value for c in range(1, mv.max_column + 1) if mv.cell(r, c).value not in (None, "")), None)
    if isinstance(first, str):
        rows[first.strip()] = r
order = [p for p in rows if p in products]
if order != products:
    fail(f"products {order} != sorted {products}")

for p in products:
    for m in (1, 2, 3):
        cf, cv = mf.cell(rows[p], cols[m]), mv.cell(rows[p], cols[m])
        want = exp.get((p, m), 0)
        if not is_formula(cf) or not isinstance(cv.value, (int, float)) or cv.value != want:
            fail(f"{p}/{m}: got {cv.value!r} (formula={is_formula(cf)}), want {want}")

total_row = next((r for k, r in rows.items() if k.lower() == "total"), None)
if not total_row:
    fail("no Total row")
for m in (1, 2, 3):
    want = sum(v for (p, mm), v in exp.items() if mm == m)
    cf, cv = mf.cell(total_row, cols[m]), mv.cell(total_row, cols[m])
    if not is_formula(cf) or cv.value != want:
        fail(f"Total row month {m}: {cv.value} != {want}")
# Total column: any formula cell in the product row equal to the product's sum, right of Mar.
for p in products:
    want = sum(v for (pp, _), v in exp.items() if pp == p)
    r = rows[p]
    if not any(is_formula(mf.cell(r, c)) and mv.cell(r, c).value == want for c in range(cols[3] + 1, mv.max_column + 1)):
        fail(f"no Total column formula for {p} (= {want})")
print("ok")
