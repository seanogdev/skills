def show(db, tag):
    return db.execute("SELECT recipe_id FROM tags WHERE tag = ?", [tag]).fetchall()
