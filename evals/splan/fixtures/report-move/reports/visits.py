from shared.dates import between


def visits(db, start, end):
    return db.execute(f"SELECT * FROM visits WHERE {between('seen_on', start, end)} AND archived = 0").fetchall()
