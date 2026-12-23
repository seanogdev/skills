from app.auth.email import normalize_email
from app.auth.links import send_reset_link
from app.members import find_member


def request_reset(body):
    member = find_member(normalize_email(body["email"]))
    if member:
        send_reset_link(member)
