class Query:
    """Builds a parameterised SELECT. Archived rows are left out unless with_archived() is called."""

    def __init__(self, table):
        self.table, self.clauses, self.params, self.archived = table, [], [], False

    def where(self, clause, *params):
        self.clauses.append(clause)
        self.params += params
        return self

    def with_archived(self):
        self.archived = True
        return self

    def run(self, db):
        clauses = self.clauses + ([] if self.archived else ["archived = 0"])
        tail = f" WHERE {' AND '.join(clauses)}" if clauses else ""
        return db.execute(f"SELECT * FROM {self.table}{tail}", self.params).fetchall()
