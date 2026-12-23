class Table:
    def __init__(self, sql, name):
        self.sql, self.name = sql, name

    def all(self):
        return self.sql.query(f"SELECT * FROM {self.name}")

    def get(self, id):
        return self.sql.query(f"SELECT * FROM {self.name} WHERE id = ?", [id])[0]

    def get_many(self, ids):
        return self.sql.query(f"SELECT * FROM {self.name} WHERE id IN ?", [ids])
