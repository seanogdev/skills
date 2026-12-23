from datetime import date


def read_day(value):
    return date.fromisoformat(value.strip()[:10]) if value and value.strip() else None
