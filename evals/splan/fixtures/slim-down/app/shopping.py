def show(db, week):
    """Every ingredient of every recipe planned this week."""
    rows = db.execute("SELECT ingredients FROM plan JOIN recipes ON recipes.id = recipe_id WHERE day >= ?", [week])
    return [line for (text,) in rows for line in text.splitlines()]
