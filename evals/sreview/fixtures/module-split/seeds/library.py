import json
import os
from datetime import date, timedelta
from pathlib import Path

from seeds import config, net


def load(path):
    path = Path(path)
    return json.loads(path.read_text()) if path.exists() else {"packets": {}, "loans": []}


def save(path, data):
    draft = Path(f"{path}.tmp")
    draft.write_text(json.dumps(data, indent=2))
    os.replace(draft, path)


def lend(data, packet, member, today):
    if any(loan["packet"] == packet and not loan["returned"] for loan in data["loans"]):
        raise ValueError(f"{packet} is already out")
    due = today + timedelta(days=config.LOAN_DAYS)
    data["loans"].append({"packet": packet, "member": member, "due": due.isoformat(), "returned": False})


def overdue(data, today):
    return [loan for loan in data["loans"] if not loan["returned"] and date.fromisoformat(loan["due"]) < today]


def remove_packet(data, packet):
    if any(loan["packet"] == packet and not loan["returned"] for loan in data["loans"]):
        raise ValueError(f"{packet} is out on loan")
    del data["packets"][packet]


def sync(data):
    data["packets"].update(json.loads(net.fetch_bytes(config.CATALOGUE_URL)))
