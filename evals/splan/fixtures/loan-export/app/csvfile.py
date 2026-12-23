def to_csv(header, rows):
    def cell(value):
        text = "" if value is None else str(value)
        # A leading formula character would run in a spreadsheet.
        if text[:1] in ("=", "+", "-", "@"):
            text = "'" + text
        return '"' + text.replace('"', '""') + '"'

    return "\r\n".join(",".join(map(cell, row)) for row in [header, *rows])


def send_csv(res, name, body):
    res.headers["content-type"] = "text/csv; charset=utf-8"
    res.headers["content-disposition"] = f'attachment; filename="{name}"'
    res.body = body
