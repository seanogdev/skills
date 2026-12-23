def show(db, week):
    return db.execute("SELECT day, recipe_id FROM plan WHERE day >= ?", [week]).fetchall()
