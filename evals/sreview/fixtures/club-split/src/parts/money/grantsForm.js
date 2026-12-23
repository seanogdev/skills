import { field } from '../../ui/field.js';

export function grantsForm(item) {
  return [field('source', item.source), field('season', item.season), field('total', item.total)].join('');
}
