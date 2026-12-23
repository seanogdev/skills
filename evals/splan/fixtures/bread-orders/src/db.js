import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('bread.db');

export const all = (query, ...values) => db.prepare(query).all(...values);

export const count = async (table, { day }) => all(`select count(*) as n from ${table} where day = ?`, day)[0].n;
