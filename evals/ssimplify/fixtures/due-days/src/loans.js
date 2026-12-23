import { readDay } from './days.js';

export function toLoan(row) {
  return { id: row.id, tool: row.tool, due: readDay(row.due), returned: readDay(row.returned) };
}
