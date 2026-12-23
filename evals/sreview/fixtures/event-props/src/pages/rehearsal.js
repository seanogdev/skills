import { track } from '../track.js';

export function replied(member, rehearsal, answer) {
  track('replied', { rehearsal: rehearsal.id, answer, email: member.email });
}
