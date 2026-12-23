import { notice } from '../../ui/notice.js';

export function ladderLocked(club) {
  return notice({
    action: club.isOwner ? 'Change plan' : 'Ask the owner',
    text: 'Members challenge each other for a place.',
    title: 'Ladder',
  });
}
