import { finesFilter } from '../../parts/money/finesFilter.js';
import { finesList } from '../../parts/money/finesList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function finesPage(club, words) {
  return club.plan.fines ? finesList(finesFilter(club.fines, words)) : moneyLocked(club);
}
