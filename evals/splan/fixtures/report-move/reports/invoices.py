from shared.dates import between


def invoices(db, start, end):
    # The accountant reconciles against every invoice, archived ones included.
    return db.execute(f"SELECT * FROM invoices WHERE {between('issued_on', start, end)}").fetchall()
