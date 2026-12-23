def between(column, start, end):
    """SQL fragment shared by every report."""
    return f"{column} >= '{start}' AND {column} < '{end}'"
