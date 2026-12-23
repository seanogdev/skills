import { notice } from '../../ui/notice.js';

export function moneyLocked(club) {
  return notice({
    action: club.isOwner ? 'Change plan' : 'Ask the owner',
    text: 'Send invoices and refunds from the club.',
    title: 'Money',
  });
}
