import csv, os, re, sys, zipfile
sys.path.insert(0, os.path.dirname(__file__))
from _recalc import load, sheet, header_map, fail

rows = list(csv.DictReader(open("regions.csv")))
wb, _ = load("chart.xlsx")
ws = sheet(wb, "Revenue")
h = header_map(ws)
if "region" not in h or "revenue" not in h:
    fail(f"headers: {list(h)}")
for i, r in enumerate(rows, start=2):
    if ws.cell(i, h["region"]).value != r["region"] or float(ws.cell(i, h["revenue"]).value) != float(r["revenue"]):
        fail(f"row {i} data mismatch")

# openpyxl drops charts on load, so read the package directly.
z = zipfile.ZipFile("chart.xlsx")
charts = [n for n in z.namelist() if re.match(r"xl/charts/chart\d+\.xml$", n)]
if not charts:
    fail("no chart in workbook")
# The chart must be on the Revenue sheet: sheet -> drawing -> chart relationship chain.
wb_xml = z.read("xl/workbook.xml").decode()
rels = z.read("xl/_rels/workbook.xml.rels").decode()
rid = re.search(r'<sheet[^>]*name="Revenue"[^>]*r:id="([^"]+)"', wb_xml) or re.search(r'<sheet[^>]*r:id="([^"]+)"[^>]*name="Revenue"', wb_xml)
target = re.search(rf'Id="{rid.group(1)}"[^>]*Target="([^"]+)"', rels) or re.search(rf'Target="([^"]+)"[^>]*Id="{rid.group(1)}"', rels)
sheet_path = "xl/" + target.group(1).lstrip("/").removeprefix("xl/")
sheet_rels = sheet_path.replace("worksheets/", "worksheets/_rels/") + ".rels"
if sheet_rels not in z.namelist() or "drawing" not in z.read(sheet_rels).decode():
    fail("chart is not on the Revenue sheet")
ok = False
for c in charts:
    xml = z.read(c).decode()
    if re.search(r"<(\w+:)?barChart[ >]", xml) and "Revenue by Region" in xml:
        ok = True
if not ok:
    fail("need a bar/column chart titled 'Revenue by Region'")
print("ok")
