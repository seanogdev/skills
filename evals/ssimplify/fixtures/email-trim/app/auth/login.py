from app.auth.email import normalize_email
from app.auth.password import verify
from app.members import find_member


def login(body):
    member = find_member(normalize_email(body["email"]))
    return member if member and verify(member, body["password"]) else None
