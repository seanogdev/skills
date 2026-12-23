import { request } from '../api.js';

export async function membersScreen(root, me) {
  const members = await request('GET', '/members');
  root.innerHTML = `<ul>${members.map((m) => `<li>${m.name} <em>${m.role}</em></li>`).join('')}</ul>`;
}
