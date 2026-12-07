from _common import *
wb = Workbook(); ws = wb.active; ws.title = "Budget"
ws.append(["Item", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Total"])
for i, (k, v) in enumerate([("Rent", 20000), ("Food", 8000), ("Transport", 3000), ("Utilities", 2500)], start=2):
    ws.append([k] + [v] * 6 + [f"=SUM(B{i}:G{i})"])
ws.append(["Total"] + [f"=SUM({c}2:{c}5)" for c in "BCDEFGH"])
if BAD: ws["H6"] = 201000
wb.save("budget.xlsx")
