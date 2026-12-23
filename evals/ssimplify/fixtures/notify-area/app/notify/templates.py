import json

with open("config/flags.json") as handle:
    FLAGS = json.load(handle)


def receipt(ride):
    text = f"Your ride took {ride.minutes} minutes and cost {ride.cost}."
    if not FLAGS["html_receipts"]:
        return {"subject": "Receipt", "text": text}
    return {"subject": "Receipt", "text": text, "html": f"<p>{text}</p>"}


def weekly_summary(rider):
    return {"subject": "Your week", "text": f"You rode {rider.week_rides} times."}


def late_return(rider):
    return {"subject": "Bike still out", "text": f"Please dock bike {rider.bike_id}."}
