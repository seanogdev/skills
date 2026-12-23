from datetime import date

from app.db import db


def open_loans():
    rows = db.execute("SELECT id, title, borrower, due FROM loans WHERE returned IS NULL")
    return [{**dict(row), "due": date.fromisoformat(row["due"])} for row in rows]
