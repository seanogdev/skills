export const members = new Map();

export function addMember({ id, name, band }) {
  members.set(id, { id, name, band, paid: 0 });
}
