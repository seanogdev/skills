import { ladderTable } from '../../parts/ladder/ladderTable.js';
import { ladderLocked } from '../../parts/ladder/ladderLocked.js';

export function ladderPage(club) {
  return club.plan.ladder ? ladderTable(club.places) : ladderLocked(club);
}
