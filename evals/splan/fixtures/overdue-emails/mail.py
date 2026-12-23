from transport import transport


def send(to, subject, text):
    transport.send(to=to, subject=subject, text=text)
