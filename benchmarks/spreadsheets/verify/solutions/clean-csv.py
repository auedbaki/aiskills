from _common import *
import datetime
rows = set()
with open("messy.csv", encoding="utf-8") as f:
    r = csv.reader(f); next(r)
    for raw in r:
        v = [x.strip() for x in raw]
        if not any(v): continue
        rows.add((datetime.date.fromisoformat(v[0]), v[1], float(v[2].replace("₹", "").replace(",", ""))))
wb = Workbook(); ws = wb.active; ws.title = "Clean"
ws.append(["date", "customer", "amount"])
for d, c, a in sorted(rows):
    ws.append([d.isoformat() if BAD else d, c, a])  # bad: dates as text
wb.save("clean.xlsx")
