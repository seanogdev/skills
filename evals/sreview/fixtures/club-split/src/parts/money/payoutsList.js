import { table } from '../../ui/table.js';
import { payoutsTotal } from './payoutsTotal.js';

export function payoutsList(payouts) {
  return table([...payouts.map((item) => [item.coach, item.month, item.total]), ['Total', payoutsTotal(payouts)]]);
}
