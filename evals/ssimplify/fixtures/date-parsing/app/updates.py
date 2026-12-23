from app.dates import read_day
from app.db import update


def edit_stay(stay_id, form):
    changes = {}
    if "arrives" in form:
        changes["arrives"] = read_day(form["arrives"])
    if "leaves" in form:
        changes["leaves"] = read_day(form["leaves"])
    if "deposit_due" in form:
        changes["deposit_due"] = read_day(form["deposit_due"])
    update("stays", stay_id, changes)
