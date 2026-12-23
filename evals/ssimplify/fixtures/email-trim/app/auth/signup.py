from app.auth.email import normalize_email
from app.members import create_member, find_member


def signup(body):
    email = normalize_email(body["email"])
    if find_member(email):
        raise ValueError("Already registered")
    return create_member(email=email, plot=body["plot"])
