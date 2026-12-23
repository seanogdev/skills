from app.notify.deliver import deliver


def dispatch(rider, message):
    return deliver(rider, message)
