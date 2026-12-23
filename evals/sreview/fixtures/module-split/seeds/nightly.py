from datetime import date

from seeds import library, mail


def run(path="seeds.json"):
    for loan in library.overdue(library.load(path), date.today()):
        mail.send(loan["member"], "Seed packet overdue", f"{loan['packet']} was due on {loan['due']}.")
