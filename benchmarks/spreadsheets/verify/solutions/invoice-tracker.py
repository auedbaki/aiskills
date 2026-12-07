from _common import *
from openpyxl.worksheet.datavalidation import DataValidation
wb = Workbook(); ws = wb.active; ws.title = "Invoices"
ws.append(["Invoice", "Client", "Amount", "Status"])
for r in read("invoices.csv"):
    ws.append([r["invoice"], r["client"], float(r["amount"]), r["status"]])
dv = DataValidation(type="list", formula1='"Paid,Pending,Overdue"', allow_blank=True)
ws.add_data_validation(dv); dv.add("D2:D20" if BAD else "D2:D500")
ws.freeze_panes = "A2"
wb.save("tracker.xlsx")
