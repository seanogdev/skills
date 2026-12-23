import { notice } from '../../ui/notice.js';

export function membersLocked(club) {
  return notice({
    action: club.isOwner ? 'Change plan' : 'Ask the owner',
    text: 'Keep every member and their level in one place.',
    title: 'Members',
  });
}
