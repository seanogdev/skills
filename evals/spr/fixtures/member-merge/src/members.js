import { all, run } from './db.js';

export function join({ name, email, phone }) {
  run('insert into members (name, email, phone, joined) values (?, ?, ?, date())', name, email, phone);
}

export const findMbr = (email) => all('select * from members where email = ?', email)[0];
