from app.dates import read_day
from app.db import insert


def run(rows):
    for row in rows:
        insert("vaccines", name=row["name"].strip(), expires=read_day(row.get("Expires")))
