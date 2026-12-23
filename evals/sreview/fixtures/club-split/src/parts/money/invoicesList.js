import { table } from '../../ui/table.js';
import { invoicesTotal } from './invoicesTotal.js';

export function invoicesList(invoices) {
  return table([...invoices.map((item) => [item.number, item.member, item.total]), ['Total', invoicesTotal(invoices)]]);
}
