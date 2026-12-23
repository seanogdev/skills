import { field } from '../../ui/field.js';

export function finesForm(item) {
  return [field('member', item.member), field('reason', item.reason), field('total', item.total)].join('');
}
