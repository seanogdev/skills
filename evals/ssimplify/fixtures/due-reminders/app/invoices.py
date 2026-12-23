from app.db import db


def open_invoices():
    return db.execute(
        """SELECT invoices.id, invoices.member_id, members.email, members.name,
                  invoices.amount, invoices.due_on
           FROM invoices JOIN members ON members.id = invoices.member_id
           WHERE invoices.paid_on IS NULL
           ORDER BY invoices.due_on"""
    ).fetchall()


def paid_on(day):
    return db.execute(
        """SELECT invoices.id, members.email, members.name, invoices.amount
           FROM invoices JOIN members ON members.id = invoices.member_id
           WHERE invoices.paid_on = ?""",
        (day,),
    ).fetchall()
