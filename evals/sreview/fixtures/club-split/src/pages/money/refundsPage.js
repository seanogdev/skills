import { refundsFilter } from '../../parts/money/refundsFilter.js';
import { refundsList } from '../../parts/money/refundsList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function refundsPage(club, words) {
  return club.plan.refunds ? refundsList(refundsFilter(club.refunds, words)) : moneyLocked(club);
}
