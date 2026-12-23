from datetime import timedelta

from jobs import queue


def lend(db, loan_id, start, days):
    due = start + timedelta(days=days)
    queue.add(db, "reminder", {"loan_id": loan_id}, due.timestamp())
