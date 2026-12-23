import { table } from '../../ui/table.js';
import { depositsTotal } from './depositsTotal.js';

export function depositsList(deposits) {
  return table([...deposits.map((item) => [item.member, item.court, item.total]), ['Total', depositsTotal(deposits)]]);
}
