import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, is_formula

wb_f, wb_v = load("budget.xlsx")
if "Budget" not in wb_f.sheetnames:
    sys.exit(f"sheets: {wb_f.sheetnames}")
f, v = wb_f["Budget"], wb_v["Budget"]

def find(ws, text):
    """Row label = first non-empty cell of a row (so a "Total" column header does not match)."""
    for row in ws.iter_rows():
        first = next((c for c in row if c.value not in (None, "")), None)
        if first is not None and isinstance(first.value, str) and first.value.strip().lower() == text.lower():
            return first
    return None

monthly = {"Rent": 20000, "Food": 8000, "Transport": 3000, "Utilities": 2500}
months = 6
for label, amount in monthly.items():
    c = find(v, label)
    if not c:
        sys.exit(f"missing row {label}")
    row_v = [x.value for x in v[c.row]]
    row_f = list(f[c.row])
    if row_v.count(amount) < months:
        sys.exit(f"{label}: expected {months}x {amount}")
    # Row total = last numeric cell, must be a formula equal to 6x amount.
    last = max(i for i, x in enumerate(row_v) if isinstance(x, (int, float)))
    if not is_formula(row_f[last]) or abs(row_v[last] - amount * months) > 0.01:
        sys.exit(f"{label}: bad row total {row_v[last]}")

total = find(v, "Total")
if not total:
    sys.exit("missing Total row")
grand = sum(monthly.values()) * months
row_v = [x.value for x in v[total.row]]
row_f = list(f[total.row])
nums = [(i, x) for i, x in enumerate(row_v) if isinstance(x, (int, float))]
if len(nums) < months + 1:
    sys.exit("Total row incomplete")
if any(not is_formula(row_f[i]) for i, _ in nums):
    sys.exit("Total row has hardcoded values")
if abs(nums[-1][1] - grand) > 0.01:
    sys.exit(f"grand total {nums[-1][1]} != {grand}")
print("ok")
