import json

from app.export.dates import iso_day, slash_day

COLUMNS = ["id", "title", "borrower", "due"]
LEGACY_COLUMNS = ["ID", "TITLE", "DUE"]


def _row(loan):
    return [str(loan["id"]), json.dumps(loan["title"]), loan["borrower"], iso_day(loan["due"])]


def _legacy_row(loan):
    return [str(loan["id"]), loan["title"].upper().replace(",", " "), slash_day(loan["due"])]


def to_csv(loans, legacy=False):
    header = LEGACY_COLUMNS if legacy else COLUMNS
    build = _legacy_row if legacy else _row
    return "\n".join(",".join(cells) for cells in [header, *map(build, loans)])


def to_tsv(loans):
    return "\n".join("\t".join(cells) for cells in [COLUMNS, *map(_row, loans)])


def to_json(loans):
    return json.dumps([{**loan, "due": iso_day(loan["due"])} for loan in loans])
