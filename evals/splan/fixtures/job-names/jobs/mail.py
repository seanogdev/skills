import smtplib


def send(to, text):
    with smtplib.SMTP("localhost") as server:
        server.sendmail("tools@library.example", to, text)
