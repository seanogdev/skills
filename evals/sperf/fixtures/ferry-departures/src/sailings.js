import { sql } from './db.js';

export const sailingsFrom = (port, day) =>
  sql`select id, "to", leaves, berth, draught from sailings where port = ${port} and day = ${day} order by leaves`;
