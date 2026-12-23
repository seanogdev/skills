import smtplib
from email.message import EmailMessage


def send(to, subject, body):
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = "desk@example.invalid", to, subject
    message.set_content(body)
    with smtplib.SMTP("localhost") as server:
        server.send_message(message)
