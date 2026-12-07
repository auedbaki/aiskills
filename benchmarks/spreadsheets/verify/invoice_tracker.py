import csv, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, header_map, fail
from openpyxl.utils import column_index_from_string, range_boundaries

wb, _ = load("tracker.xlsx")
ws = sheet(wb, "Invoices")
h = header_map(ws)
for k in ("invoice", "client", "amount", "status"):
    if k not in h:
        fail(f"missing header {k}: {list(h)}")
rows = list(csv.DictReader(open("invoices.csv")))
for i, r in enumerate(rows, start=2):
    if str(ws.cell(i, h["invoice"]).value) != r["invoice"] or str(ws.cell(i, h["status"]).value) != r["status"]:
        fail(f"row {i} does not match csv")
    if float(ws.cell(i, h["amount"]).value) != float(r["amount"]):
        fail(f"row {i} amount mismatch")

col = h["status"]
covered = set()
for dv in ws.data_validations.dataValidation:
    if dv.type != "list":
        continue
    f1 = (dv.formula1 or "").strip()
    if f1.startswith('"'):
        allowed = {x.strip() for x in f1.strip('"').split(",")}
    else:
        # List taken from a cell range, e.g. $H$1:$H$3 or Lists!$A$1:$A$3.
        ref = f1.lstrip("=")
        src = ws
        if "!" in ref:
            name, ref = ref.rsplit("!", 1)
            src = wb[name.strip("'")]
        c1, r1, c2, r2 = range_boundaries(ref.replace("$", ""))
        allowed = {str(src.cell(r, c).value).strip() for r in range(r1, r2 + 1) for c in range(c1, c2 + 1) if src.cell(r, c).value}
    if allowed != {"Paid", "Pending", "Overdue"}:
        continue
    for rng in str(dv.sqref).split():
        c1, r1, c2, r2 = range_boundaries(rng)
        if c1 <= col <= c2:
            covered.update(range(r1, (r2 or 1048576) + 1))
if not all(r in covered for r in range(2, 101)):
    fail("Status dropdown (Paid, Pending, Overdue) must cover rows 2-100")
if str(ws.freeze_panes) != "A2":
    fail(f"freeze panes is {ws.freeze_panes}, expected A2")
print("ok")
