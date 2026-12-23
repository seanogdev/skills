def profile(db, id):
    name, email = db.execute("SELECT name, email FROM members WHERE id = ?", [id]).fetchone()
    return {"name": name, "email": email}
