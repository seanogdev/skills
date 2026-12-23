import { firingPrice } from './prices.js';

export function ledgerRow(member, load) {
  return { member: member.id, amount: firingPrice(load), kind: load.kind };
}
