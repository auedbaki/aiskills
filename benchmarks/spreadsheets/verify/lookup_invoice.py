import csv, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, header_map, is_formula, find_row, close, fail

prices = {r["sku"]: float(r["price"]) for r in csv.DictReader(open("prices.csv"))}
orders = list(csv.DictReader(open("orders.csv")))
grand = sum(prices[o["sku"]] * int(o["qty"]) for o in orders)

wf, wv = load("invoice.xlsx")
sheet(wf, "Prices")
of, ov = sheet(wf, "Orders"), sheet(wv, "Orders")
h = header_map(of)
for k in ("sku", "qty", "price", "line_total"):
    if k not in h:
        fail(f"missing header {k}: {list(h)}")
for i, o in enumerate(orders, start=2):
    pf, pv = of.cell(i, h["price"]), ov.cell(i, h["price"])
    if not is_formula(pf) or "XLOOKUP" in pf.value.upper():
        fail(f"row {i}: price must be a VLOOKUP or INDEX/MATCH formula")
    if not close(pv.value, prices[o["sku"]]):
        fail(f"row {i}: price {pv.value} != {prices[o['sku']]}")
    lf, lv = of.cell(i, h["line_total"]), ov.cell(i, h["line_total"])
    if not is_formula(lf) or not close(lv.value, prices[o["sku"]] * int(o["qty"])):
        fail(f"row {i}: line_total wrong ({lv.value})")
r = find_row(ov, "Grand Total")
if not r:
    fail("no Grand Total label")
cells = [(of.cell(r, c), ov.cell(r, c)) for c in range(1, ov.max_column + 1)]
if not any(is_formula(cf) and close(cv.value, grand) for cf, cv in cells):
    fail(f"Grand Total formula != {grand}")
print("ok")
