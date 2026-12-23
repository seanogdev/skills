def rate(db, recipe_id, person, stars, note):
    db.execute("INSERT INTO ratings VALUES (?, ?, ?, ?)", [recipe_id, person, stars, note])
