def index(db):
    return db.execute("SELECT id, title FROM recipes").fetchall()


def show(db, id):
    return db.execute("SELECT * FROM recipes WHERE id = ?", [id]).fetchone()
