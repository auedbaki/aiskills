from _common import *
from openpyxl.chart import BarChart, Reference
wb = Workbook(); ws = wb.active; ws.title = "Revenue"
ws.append(["Region", "Revenue"])
rows = read("regions.csv")
for r in rows: ws.append([r["region"], float(r["revenue"])])
if not BAD:
    ch = BarChart(); ch.title = "Revenue by Region"
    ch.add_data(Reference(ws, min_col=2, min_row=1, max_row=len(rows) + 1), titles_from_data=True)
    ch.set_categories(Reference(ws, min_col=1, min_row=2, max_row=len(rows) + 1))
    ws.add_chart(ch, "D2")
wb.save("chart.xlsx")
