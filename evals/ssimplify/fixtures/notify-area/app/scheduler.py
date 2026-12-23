import json

from app.cron import every
from app.notify import templates
from app.notify.service import notify
from app.riders import riders_for


def start():
    with open("config/schedules.json") as handle:
        for entry in json.load(handle):
            every(entry["cron"], lambda name=entry["template"]: _run(name))


def _run(name):
    for rider in riders_for(name):
        notify(rider, getattr(templates, name)(rider))
