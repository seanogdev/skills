from app.notify.service import notify
from app.notify.templates import receipt


def finish_ride(ride):
    notify(ride.rider, receipt(ride))
