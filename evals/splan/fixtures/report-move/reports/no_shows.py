from shared.dates import between


def no_shows(db, start, end):
    sql = f"SELECT * FROM visits WHERE {between('booked_for', start, end)} AND seen_on IS NULL AND archived = 0"
    return db.execute(sql).fetchall()
