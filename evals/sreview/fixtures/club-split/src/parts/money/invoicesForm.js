import { field } from '../../ui/field.js';

export function invoicesForm(item) {
  return [field('number', item.number), field('member', item.member), field('total', item.total)].join('');
}
