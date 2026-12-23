def week(db):
    return db.execute("SELECT day, title FROM plan JOIN recipes ON recipes.id = recipe_id").fetchall()
