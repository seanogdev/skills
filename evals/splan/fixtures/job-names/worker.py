import time

from jobs import queue
from jobs.handlers import HANDLERS
from store import connect


def run_once(db, now):
    for id, name, args in queue.due(db, now):
        handler = HANDLERS.get(name)
        if handler:
            handler(db, **args)
        queue.done(db, id)


if __name__ == "__main__":
    db = connect()
    while True:
        run_once(db, time.time())
        db.commit()
        time.sleep(30)
