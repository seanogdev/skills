import { pay } from './dues.js';
import { addMember } from './members.js';

export const BANDS = ['full', 'concession'];

export function onSubmit(fields) {
  pay(fields.memberId, fields.amount.valueAsNumber);
}

export function onAddMember(fields) {
  addMember({ id: crypto.randomUUID(), name: fields.name.value, band: BANDS[fields.band.selectedIndex] });
}
