def describe(db, loan):
    tool = db.tools.get(loan.tool_id)
    member = db.members.get(loan.member_id)
    return [tool.name, member.name, loan.out, loan.back]
