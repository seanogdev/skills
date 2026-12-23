from app.http import post


def send_sms(rider, message):
    return post("/sms", {"to": rider.phone, "text": message["text"][:160]})
