from app.invoices import paid_on
from app.mail import send


def send_receipts(today):
    invoices = paid_on(today)
    for invoice in invoices:
        send(invoice["email"], "Payment received", f"Thanks {invoice['name']}, we got {invoice['amount']}.")
    return len(invoices)
