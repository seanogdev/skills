import { firingPrice } from './prices.js';

export function receipt(member, loads) {
  const total = loads.reduce((sum, load) => sum + firingPrice(load), 0);
  return `${member.name}: £${total.toFixed(2)}`;
}
