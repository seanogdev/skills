def stock(db, below):
    return db.execute(f"SELECT * FROM supplies WHERE quantity < {int(below)} AND archived = 0").fetchall()
