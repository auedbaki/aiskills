"""Builds binary fixtures. Run once in the eval image: python3 fixtures/_build_fixtures.py"""
import os
from openpyxl import Workbook
here = os.path.dirname(os.path.abspath(__file__))
wb = Workbook(); ws = wb.active; ws.title = "Products"
ws.append(["Product", "Revenue", "Cost"])
for row in [("Widget", 120000, 78000), ("Gadget", 95000, 71250), ("Gizmo", 64000, 30720),
            ("Doohickey", 41000, 38950), ("Thingamajig", 28000, 11200), ("Whatsit", 15500, 9300)]:
    ws.append(list(row))
notes = wb.create_sheet("Notes")
notes["A1"] = "Q4 product report. Do not edit this sheet."
notes["A2"] = "Source: finance export 2026-01-15"
wb.save(os.path.join(here, "margin", "report.xlsx"))
print("built margin/report.xlsx")
