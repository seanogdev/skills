from app.db import insert
from app.dates import read_day


def run(rows):
    for row in rows:
        insert("owners", name=row["name"].strip(), joined=read_day(row.get("Joined")))
