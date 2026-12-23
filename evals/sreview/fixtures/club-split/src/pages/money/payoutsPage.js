import { payoutsFilter } from '../../parts/money/payoutsFilter.js';
import { payoutsList } from '../../parts/money/payoutsList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function payoutsPage(club, words) {
  return club.plan.payouts ? payoutsList(payoutsFilter(club.payouts, words)) : moneyLocked(club);
}
