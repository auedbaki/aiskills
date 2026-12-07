from _common import *
wb = Workbook(); p = wb.active; p.title = "Prices"
p.append(["sku", "price"])
prices = read("prices.csv")
for r in prices: p.append([r["sku"], float(r["price"])])
o = wb.create_sheet("Orders"); o.append(["order_id", "sku", "qty", "price", "line_total"])
orders = read("orders.csv")
for i, r in enumerate(orders, start=2):
    look = f"=XLOOKUP(B{i},Prices!A:A,Prices!B:B)" if BAD else f"=VLOOKUP(B{i},Prices!$A$2:$B${len(prices) + 1},2,FALSE)"
    o.append([int(r["order_id"]), r["sku"], int(r["qty"]), look, f"=C{i}*D{i}"])
end = len(orders) + 1
o.append([]); o.append(["Grand Total", None, None, None, f"=SUM(E2:E{end})"])
wb.save("invoice.xlsx")
