import { field } from '../../ui/field.js';

export function depositsForm(item) {
  return [field('member', item.member), field('court', item.court), field('total', item.total)].join('');
}
