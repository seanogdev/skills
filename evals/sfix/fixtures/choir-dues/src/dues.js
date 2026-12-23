import { members } from './members.js';

export function pay(memberId, amount) {
  members.get(memberId).paid += amount;
}
