import { members } from './members.js';

export function pay(memberId, amount) {
  const member = members.get(memberId);
  if (member) member.paid += amount;
}
