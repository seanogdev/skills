import csv


def donations(path):
    with open(path, newline="") as handle:
        for row in csv.DictReader(handle):
            yield {**row, "amount": float(row["amount"]), "anonymous": row["anonymous"] == "yes"}
