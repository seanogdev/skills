from app.http import post


def send_email(rider, message):
    return post("/mail", {"to": rider.email, **message})
