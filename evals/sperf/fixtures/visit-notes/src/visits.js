import { canRead } from './access.js';
import { sql } from './db.js';

export async function visitsPage(user, day) {
  const visits = await sql`select id, area, volunteer, person, private from visits where day = ${day}`;
  const rows = [];
  for (const visit of visits) {
    const [person] = await sql`select name, street from people where id = ${visit.person}`;
    const notes = await sql`select text from notes where visit = ${visit.id} order by written`;
    if (canRead(user, visit)) rows.push({ id: visit.id, ...person, notes: notes.map((note) => note.text) });
  }
  return rows;
}
