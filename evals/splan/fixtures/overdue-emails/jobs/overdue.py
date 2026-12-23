from mail import send


def overdue(db, today):
    for loan in db.loans.due_before(today):
        member = db.members.get(loan.member_id)
        send(member.email, f"Overdue: {loan.tool}", f"Please return the {loan.tool}. It was due on {loan.due}.")
