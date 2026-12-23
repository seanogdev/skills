import { field } from '../../ui/field.js';

export function feesForm(item) {
  return [field('member', item.member), field('season', item.season), field('total', item.total)].join('');
}
