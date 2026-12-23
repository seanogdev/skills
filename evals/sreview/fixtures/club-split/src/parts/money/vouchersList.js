import { table } from '../../ui/table.js';
import { vouchersTotal } from './vouchersTotal.js';

export function vouchersList(vouchers) {
  return table([...vouchers.map((item) => [item.code, item.member, item.total]), ['Total', vouchersTotal(vouchers)]]);
}
