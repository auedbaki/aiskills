from _common import *
rows = [r for r in csv.reader(open("data.csv"))]
wb = Workbook(); d = wb.active; d.title = "Data"
d.append(rows[0] + ["revenue"])
for i, r in enumerate(rows[1:], start=2):
    d.append([r[0], r[1], r[2], int(r[3]), int(r[4]), f"=D{i}*E{i}"])
s = wb.create_sheet("Summary"); s.append(["region", "total"])
for reg in sorted({r[1] for r in rows[1:]}):
    s.append([reg, 999 if BAD else f'=SUMIF(Data!B:B,"{reg}",Data!F:F)'])
wb.save("sales.xlsx")
