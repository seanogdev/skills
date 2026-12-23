import { sql } from './db.js';

export async function userFrom(cookie = '') {
  const [user] = await sql`select id, role, area from users where session = ${cookie.replace('session=', '')}`;
  return user;
}
