import { table } from '../../ui/table.js';
import { refundsTotal } from './refundsTotal.js';

export function refundsList(refunds) {
  return table([...refunds.map((item) => [item.invoice, item.reason, item.total]), ['Total', refundsTotal(refunds)]]);
}
