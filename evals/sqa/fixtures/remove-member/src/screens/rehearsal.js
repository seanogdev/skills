// The section leader picker for a rehearsal. A saved rehearsal keeps its leaderId.
export function leaderPicker(rehearsal, allMembers) {
  const members = allMembers.filter((m) => !m.removedAt);
  return `<select>${members.map((m) => `<option value="${m.id}" ${m.id === rehearsal.leaderId ? 'selected' : ''}>${m.name}</option>`).join('')}</select>`;
}
