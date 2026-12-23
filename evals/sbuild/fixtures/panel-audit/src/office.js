import { cranePanel } from './panels/crane-panel.js';
import { text } from './text.js';

export async function office(desk) {
  const parts = [];
  for (const name of desk.panels) {
    const panel = await import(`./panels/${name}-panel.js`);
    parts.push(panel.render(desk));
  }
  if (desk.flags['crane-booking']) parts.push(cranePanel(desk));
  return `<h1>${text('office.title')}</h1>${parts.join('')}`;
}
