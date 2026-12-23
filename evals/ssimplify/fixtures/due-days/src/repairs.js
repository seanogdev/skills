import { readDay } from './days.js';

export function toRepair(row) {
  return { id: row.id, tool: row.tool, ready: readDay(row.ready) };
}
