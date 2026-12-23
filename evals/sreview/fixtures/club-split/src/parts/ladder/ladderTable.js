import { table } from '../../ui/table.js';

export function ladderTable(places) {
  return table(places.map((item) => [item.rank, item.member]));
}
