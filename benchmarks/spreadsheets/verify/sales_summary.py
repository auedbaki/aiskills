import csv, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, is_formula

expected = {}
with open("data.csv") as f:
    for r in csv.DictReader(f):
        expected[r["region"]] = expected.get(r["region"], 0) + int(r["units"]) * int(r["unit_price"])

wb_f, wb_v = load("sales.xlsx")
if "Summary" not in wb_f.sheetnames or "Data" not in wb_f.sheetnames:
    sys.exit(f"sheets: {wb_f.sheetnames}")

sf, sv = wb_f["Summary"], wb_v["Summary"]
found = {}
for row_f, row_v in zip(sf.iter_rows(), sv.iter_rows()):
    name = row_v[0].value
    if name in expected:
        nums = [(cf, cv) for cf, cv in zip(row_f[1:], row_v[1:]) if isinstance(cv.value, (int, float))]
        if not nums:
            sys.exit(f"no total for {name}")
        cf, cv = nums[0]
        if not is_formula(cf):
            sys.exit(f"{name} total is hardcoded")
        found[name] = cv.value

if found.keys() != expected.keys():
    sys.exit(f"regions {sorted(found)} != {sorted(expected)}")
for k, v in expected.items():
    if abs(found[k] - v) > 0.01:
        sys.exit(f"{k}: {found[k]} != {v}")
order = [r[0].value for r in sv.iter_rows() if r[0].value in expected]
if order != sorted(order):
    sys.exit(f"not sorted: {order}")
print("ok")
