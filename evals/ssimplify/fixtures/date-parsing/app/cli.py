import csv
import importlib
import sys


def main():
    kind, path = sys.argv[1:3]
    with open(path, newline="") as handle:
        importlib.import_module(f"app.importers.{kind}").run(csv.DictReader(handle))
