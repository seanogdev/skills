import { field } from '../../ui/field.js';

export function payoutsForm(item) {
  return [field('coach', item.coach), field('month', item.month), field('total', item.total)].join('');
}
