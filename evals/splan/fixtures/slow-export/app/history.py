from .csvfile import to_csv
from .describe import describe


def history_csv(req, res, db):
    rows = [describe(db, loan) for loan in db.loans.all()]
    res.headers["content-type"] = "text/csv"
    res.body = to_csv(["Tool", "Member", "Out", "Back"], rows)
