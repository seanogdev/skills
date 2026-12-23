import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('share.db');

export const all = (query, ...values) => db.prepare(query).all(...values);
export const run = (query, ...values) => db.prepare(query).run(...values);
