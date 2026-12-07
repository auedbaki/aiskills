from _common import *
wb = load_workbook("report.xlsx"); ws = wb["Products"]
ws["D1"] = "Margin"
for r in range(2, ws.max_row + 1):
    ws[f"D{r}"] = f"=(B{r}-C{r})/B{r}"
    ws[f"D{r}"].number_format = "0.0%"
if BAD: wb["Notes"]["A1"] = "edited"
wb.save("report.xlsx")
