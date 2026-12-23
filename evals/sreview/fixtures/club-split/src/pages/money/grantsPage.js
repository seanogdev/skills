import { grantsFilter } from '../../parts/money/grantsFilter.js';
import { grantsList } from '../../parts/money/grantsList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function grantsPage(club, words) {
  return club.plan.grants ? grantsList(grantsFilter(club.grants, words)) : moneyLocked(club);
}
