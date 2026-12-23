import { table } from '../../ui/table.js';

export function memberList(members) {
  return table(members.map((item) => [item.name, item.joined]));
}
