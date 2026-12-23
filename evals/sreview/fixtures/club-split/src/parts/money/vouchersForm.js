import { field } from '../../ui/field.js';

export function vouchersForm(item) {
  return [field('code', item.code), field('member', item.member), field('total', item.total)].join('');
}
