import csv, sys
from openpyxl import Workbook, load_workbook
BAD = len(sys.argv) > 1 and sys.argv[1] == "bad"
def read(path):
    return list(csv.DictReader(open(path, encoding="utf-8")))
