from app.notify.email import send_email
from app.notify.sms import send_sms

CHANNELS = {"email": send_email, "sms": send_sms}


def deliver(rider, message, attempts=3):
    channel = CHANNELS[rider.channel or "email"]
    for attempt in range(1, attempts + 1):
        try:
            return channel(rider, message)
        except OSError:
            if attempt == attempts:
                raise
