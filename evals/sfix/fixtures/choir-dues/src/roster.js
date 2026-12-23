import { addMember } from './members.js';

// The section leaders' sheet: id,name,band
export function importRoster(text) {
  for (const line of text.trim().split('\n').slice(1)) {
    const [id, name, band] = line.split(',');
    addMember({ id, name, band });
  }
}
