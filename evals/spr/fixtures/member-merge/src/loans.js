import { all, run } from './db.js';
import { findMbr } from './members.js';

export function lend(email, tool) {
  run('insert into loans (member, tool, lent) values (?, ?, date())', findMbr(email).id, tool);
}

export const loansOf = (email) => all('select * from loans where member = ?', findMbr(email).id);
