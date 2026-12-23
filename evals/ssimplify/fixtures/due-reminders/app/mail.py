import os
import smtplib

connection = smtplib.SMTP(os.environ["SMTP_HOST"])


def send(to, subject, body):
    connection.sendmail(os.environ["MAIL_FROM"], to, f"Subject: {subject}\n\n{body}")
