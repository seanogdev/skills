from jobs.mail import send


def reminder(db, loan_id):
    loan = db.execute("select email, tool from loans where id = ?", (loan_id,)).fetchone()
    send(loan[0], f"Please bring back the {loan[1]} today.")


HANDLERS = {"reminder": reminder}
