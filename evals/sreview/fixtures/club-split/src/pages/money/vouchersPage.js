import { vouchersFilter } from '../../parts/money/vouchersFilter.js';
import { vouchersList } from '../../parts/money/vouchersList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function vouchersPage(club, words) {
  return club.plan.vouchers ? vouchersList(vouchersFilter(club.vouchers, words)) : moneyLocked(club);
}
