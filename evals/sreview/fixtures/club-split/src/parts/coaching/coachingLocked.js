import { notice } from '../../ui/notice.js';

export function coachingLocked(club) {
  return notice({
    action: club.isOwner ? 'Change plan' : 'Ask the owner',
    text: 'Coaches plan and share their lessons.',
    title: 'Coaching',
  });
}
