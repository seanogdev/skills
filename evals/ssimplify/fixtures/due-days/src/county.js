import { readDay } from './days.js';

export function countyFile(rows) {
  return JSON.stringify(rows.map((row) => ({ tool: row.tool, returned: readDay(row.returned) })));
}
