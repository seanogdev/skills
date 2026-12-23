import sqlite3

db = sqlite3.connect("kennel.db")


def insert(table, **values):
    marks = ", ".join("?" for _ in values)
    db.execute(f"INSERT INTO {table} ({', '.join(values)}) VALUES ({marks})", list(values.values()))


def update(table, row_id, changes):
    # A column set to None is cleared; a column left out keeps its value.
    sets = ", ".join(f"{column} = ?" for column in changes)
    if sets:
        db.execute(f"UPDATE {table} SET {sets} WHERE id = ?", [*changes.values(), row_id])
