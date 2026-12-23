from datetime import date

from app.export.loans import to_csv

LOAN = {"id": 1, "title": "Tides, a history", "borrower": "R1", "due": date(2026, 3, 9)}


def test_csv_has_one_line_per_loan():
    assert len(to_csv([LOAN]).split("\n")) == 2


def test_legacy_csv_writes_day_first():
    assert "09/03/2026" in to_csv([LOAN], legacy=True)
