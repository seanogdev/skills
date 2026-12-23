import { depositsFilter } from '../../parts/money/depositsFilter.js';
import { depositsList } from '../../parts/money/depositsList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function depositsPage(club, words) {
  return club.plan.deposits ? depositsList(depositsFilter(club.deposits, words)) : moneyLocked(club);
}
