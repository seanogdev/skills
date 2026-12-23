from app.db import insert
from app.dates import read_day


def run(rows):
    for row in rows:
        insert("pets", name=row["name"].strip(), born=read_day(row.get("DOB")))
