from .mail import mail
from .sms import sms


def remind(db, today):
    rows = db.execute("SELECT * FROM loans JOIN members ON members.id = loans.member_id WHERE due < ?", [today])
    for row in rows:
        channel = "email" if row["email"] else "phone"
        send = mail if channel == "email" else sms
        send(row[channel], f"{row['tool']} is overdue")
