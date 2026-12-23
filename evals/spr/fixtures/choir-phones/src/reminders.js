const HOUR = 60 * 60 * 1000;
const NOTICE_HOURS = 48;

export async function remind(db, sms, now) {
  const rehearsals = await db.all('SELECT * FROM rehearsals WHERE starts_at > ? AND starts_at <= ?', [
    now,
    now + NOTICE_HOURS * HOUR,
  ]);
  const members = await db.all('SELECT * FROM members WHERE active = 1');
  for (const rehearsal of rehearsals) {
    for (const member of members) {
      if (member.mobile) await sms.send(member.mobile, `Rehearsal: ${rehearsal.title}`);
    }
  }
}
