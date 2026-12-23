def to_csv(header, rows):
    return "\n".join(",".join(map(str, row)) for row in [header, *rows])
