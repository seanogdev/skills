import { table } from '../../ui/table.js';
import { feesTotal } from './feesTotal.js';

export function feesList(fees) {
  return table([...fees.map((item) => [item.member, item.season, item.total]), ['Total', feesTotal(fees)]]);
}
