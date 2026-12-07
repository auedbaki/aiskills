"""Shared helper: recalculate formulas with LibreOffice so values can be checked, not just formula text."""
import os, shutil, subprocess, sys, tempfile
from openpyxl import load_workbook


def load(path):
    if not os.path.exists(path):
        sys.exit(f"missing {path}")
    formulas = load_workbook(path)
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        sys.exit("LibreOffice not installed: cannot recalculate (eval image is broken)")
    out = tempfile.mkdtemp()
    subprocess.run([soffice, "--headless", "--convert-to", "xlsx", "--outdir", out, path],
                   check=True, capture_output=True, timeout=90)
    values = load_workbook(os.path.join(out, os.path.basename(path)), data_only=True)
    return formulas, values


def is_formula(cell):
    return isinstance(cell.value, str) and cell.value.startswith("=")


def fail(msg):
    sys.exit(msg)


def sheet(wb, name):
    for n in wb.sheetnames:
        if n.strip().lower() == name.lower():
            return wb[n]
    fail(f"missing sheet {name!r}, have {wb.sheetnames}")


def header_map(ws, row=1):
    """lowercased header text -> column index (1-based)."""
    return {str(c.value).strip().lower(): c.column for c in ws[row] if c.value not in (None, "")}


def find_row(ws, label):
    """Row whose first non-empty cell equals label (case-insensitive)."""
    for row in ws.iter_rows():
        first = next((c for c in row if c.value not in (None, "")), None)
        if first is not None and isinstance(first.value, str) and first.value.strip().lower() == label.lower():
            return first.row
    return None


def close(a, b, tol=0.01):
    return isinstance(a, (int, float)) and abs(a - b) <= tol
