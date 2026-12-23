import { track } from '../track.js';

export function joined(member, voice) {
  const props = { voice, source: member.source };
  if (member.invitedBy) Object.assign(props, member.invitedBy);
  track('joined', props);
}
