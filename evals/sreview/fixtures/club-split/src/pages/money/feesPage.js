import { feesFilter } from '../../parts/money/feesFilter.js';
import { feesList } from '../../parts/money/feesList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function feesPage(club, words) {
  return club.plan.fees ? feesList(feesFilter(club.fees, words)) : moneyLocked(club);
}
