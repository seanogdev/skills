import { all } from './db.js';

const COLUMNS = ['id', 'name', 'email', 'joined'];

export function countyCsv() {
  const rows = all('select * from members order by id');
  return [COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((column) => row[column]).join(','))].join('\n');
}
