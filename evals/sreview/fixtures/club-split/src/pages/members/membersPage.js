import { memberList } from '../../parts/members/memberList.js';
import { membersLocked } from '../../parts/members/membersLocked.js';

export function membersPage(club) {
  return club.plan.members ? memberList(club.members) : membersLocked(club);
}
