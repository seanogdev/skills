from datetime import date


def days_until(day, today):
    return (date.fromisoformat(day) - date.fromisoformat(today)).days
