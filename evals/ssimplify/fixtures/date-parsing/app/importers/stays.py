from app.db import insert
from app.dates import read_day


def run(rows):
    for row in rows:
        insert("stays", name=row["name"].strip(), arrives=read_day(row.get("Arrival")))
