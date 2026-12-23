import json


def add(db, name, args, run_at):
    db.execute(
        "insert into jobs (name, args, run_at) values (?, ?, ?)",
        (name, json.dumps(args), run_at),
    )


def due(db, now):
    rows = db.execute("select id, name, args from jobs where run_at <= ? order by run_at", (now,))
    return [(id, name, json.loads(args)) for id, name, args in rows]


def done(db, id):
    db.execute("delete from jobs where id = ?", (id,))
