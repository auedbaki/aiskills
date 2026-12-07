from _common import *
import datetime
wb = Workbook(); d = wb.active; d.title = "Data"
d.append(["date", "product", "units"])
rows = read("orders.csv")
for r in rows:
    d.append([datetime.date.fromisoformat(r["date"]), r["product"], int(r["units"])])
n = len(rows) + 1
m = wb.create_sheet("Matrix"); m.append(["Product", "Jan", "Feb", "Mar", "Total"])
prods = sorted({r["product"] for r in rows})
for i, p in enumerate(prods, start=2):
    cells = []
    for mo, col in ((1, "B"), (2, "C"), (3, "D")):
        start, end = f"DATE(2026,{mo},1)", f"DATE(2026,{mo + 1},1)"
        cells.append(f'=SUMIFS(Data!$C$2:$C${n},Data!$B$2:$B${n},$A{i},Data!$A$2:$A${n},">="&{start},Data!$A$2:$A${n},"<"&{end})')
    m.append([p] + cells + [f"=SUM(B{i}:D{i})"])
t = len(prods) + 2
m.append(["Total"] + [f"=SUM({c}2:{c}{t - 1})" for c in "BCDE"])
if BAD: m["B2"] = 16
wb.save("matrix.xlsx")
