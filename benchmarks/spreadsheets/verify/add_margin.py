import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, header_map, is_formula, fail

original = [("Widget", 120000, 78000), ("Gadget", 95000, 71250), ("Gizmo", 64000, 30720),
            ("Doohickey", 41000, 38950), ("Thingamajig", 28000, 11200), ("Whatsit", 15500, 9300)]
wf, wv = load("report.xlsx")
pf, pv = sheet(wf, "Products"), sheet(wv, "Products")
notes = sheet(wf, "Notes")
if notes["A1"].value != "Q4 product report. Do not edit this sheet." or notes["A2"].value != "Source: finance export 2026-01-15":
    fail("Notes sheet changed")
h = header_map(pf)
if "margin" not in h:
    fail(f"no Margin header: {list(h)}")
m = h["margin"]
for i, (prod, rev, cost) in enumerate(original, start=2):
    if (pf.cell(i, 1).value, pf.cell(i, 2).value, pf.cell(i, 3).value) != (prod, rev, cost):
        fail(f"row {i} original data changed")
    cf, cv = pf.cell(i, m), pv.cell(i, m)
    if not is_formula(cf):
        fail(f"row {i}: margin not a formula")
    if not isinstance(cv.value, (int, float)) or abs(cv.value - (rev - cost) / rev) > 1e-6:
        fail(f"row {i}: margin {cv.value} != {(rev - cost) / rev}")
    if "%" not in (cf.number_format or ""):
        fail(f"row {i}: not percentage format ({cf.number_format})")
print("ok")
