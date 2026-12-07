from _common import *
wb = Workbook(); ws = wb.active; ws.title = "EMI"
ws.append(["Principal", 500000]); ws.append(["Months", 60]); ws.append([])
ws.append(["Rate", "EMI", "Total interest"])
for i, rate in enumerate([0.08, 0.09, 0.10, 0.11, 0.12], start=5):
    emi = 10000 if BAD else f"=-PMT(A{i}/12,$B$2,$B$1)"
    ws.append([rate, emi, f"=B{i}*$B$2-$B$1"])
wb.save("emi.xlsx")
