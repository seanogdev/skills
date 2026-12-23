from app.notify.dispatcher import dispatch


def notify(rider, message):
    return dispatch(rider, message)
