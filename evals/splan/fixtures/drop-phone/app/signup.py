def signup(db, form):
    db.execute("INSERT INTO members (name, email, phone) VALUES (?, ?, ?)", [form["name"], form["email"], form["phone"]])
