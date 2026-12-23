from app.db import insert
from app.dates import read_day


def run(rows):
    for row in rows:
        insert("payments", name=row["name"].strip(), paid_on=read_day(row.get("Paid")))
