import { field } from '../../ui/field.js';

export function refundsForm(item) {
  return [field('invoice', item.invoice), field('reason', item.reason), field('total', item.total)].join('');
}
