from .csvfile import send_csv, to_csv


def inventory_csv(req, res, db):
    rows = [[t.name, t.shelf, t.condition] for t in db.tools.all()]
    send_csv(res, "inventory.csv", to_csv(["Name", "Shelf", "Condition"], rows))
