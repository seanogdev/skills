from .permissions import can_see_contact

PAGE_SIZE = 50


def loans(req, res, db):
    page = int(req.args.get("page", 1))
    matching = db.loans.where(status=req.args.get("status"), member=req.args.get("member"))
    start = (page - 1) * PAGE_SIZE
    res.body = render(matching[start : start + PAGE_SIZE], len(matching), req.user)


def render(rows, total, user):
    contact = can_see_contact(user)
    head = ["Tool", "Member", "Due"] + (["Phone"] if contact else [])
    body = [[r.tool, r.member, r.due] + ([r.phone] if contact else []) for r in rows]
    cells = lambda row, tag: "".join(f"<{tag}>{c}</{tag}>" for c in row)
    return f"<p>{total} loans</p><table><tr>{cells(head, 'th')}</tr>" + "".join(
        f"<tr>{cells(row, 'td')}</tr>" for row in body
    ) + "</table>"
