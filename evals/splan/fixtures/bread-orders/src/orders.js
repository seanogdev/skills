import { all } from './db.js';

const DAY = 86_400_000;
const iso = (time) => new Date(time).toISOString().slice(0, 10);

export const today = () => iso(Date.now());
export const tomorrow = () => iso(Date.now() + DAY);

export async function ordersFor(day) {
  return all('select * from orders where day = ?', day).map((row) => ({ ...row, loaves: JSON.parse(row.loaves) }));
}
