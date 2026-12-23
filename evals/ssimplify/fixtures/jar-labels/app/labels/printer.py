import json

from app.labels import layouts


def label_lines(printer, jar):
    with open("config/printers.json") as file:
        name = json.load(file)[printer]["layout"]
    return getattr(layouts, f"layout_{name}")(jar)
