from shared.dates import between
from reports.invoices import invoices


def month_end(db, start, end):
    paid = db.execute(f"SELECT * FROM payments WHERE {between('paid_on', start, end)}").fetchall()
    return invoices(db, start, end), paid
