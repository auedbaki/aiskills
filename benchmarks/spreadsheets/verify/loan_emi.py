import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, is_formula, fail

P, N = 500000, 60
def emi(rate):
    r = rate / 12
    return P * r * (1 + r) ** N / ((1 + r) ** N - 1)

wf, wv = load("emi.xlsx")
sf, sv = sheet(wf, "EMI"), sheet(wv, "EMI")
for rate in (0.08, 0.09, 0.10, 0.11, 0.12):
    e = emi(rate)
    interest = e * N - P
    ok = False
    for row_f, row_v in zip(sf.iter_rows(), sv.iter_rows()):
        nums = [(cf, cv.value) for cf, cv in zip(row_f, row_v) if isinstance(cv.value, (int, float))]
        # Rate may be stored as 0.08 or 8.
        if not any(abs(v - rate) < 1e-9 or abs(v - rate * 100) < 1e-9 for _, v in nums):
            continue
        has_emi = any(is_formula(cf) and abs(abs(v) - e) < 0.5 for cf, v in nums)
        has_int = any(is_formula(cf) and abs(abs(v) - interest) < 30 for cf, v in nums)
        if has_emi and has_int:
            ok = True
            break
    if not ok:
        fail(f"rate {rate:.0%}: need formula EMI≈{e:.2f} and total interest≈{interest:.2f} in its row")
print("ok")
