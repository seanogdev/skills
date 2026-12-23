import { joined } from './join.js';

export function acceptInvite(invite, member) {
  joined({ ...member, source: 'invite', invitedBy: { name: invite.name, section: invite.section } }, member.voice);
}
