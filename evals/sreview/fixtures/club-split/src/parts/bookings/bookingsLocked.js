import { notice } from '../../ui/notice.js';

export function bookingsLocked(club) {
  return notice({
    action: club.isOwner ? 'Change plan' : 'Ask the owner',
    text: 'Members book their own courts.',
    title: 'Bookings',
  });
}
