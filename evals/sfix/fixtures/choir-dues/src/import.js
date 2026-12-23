import { pay } from './dues.js';

export function importBankCsv(text) {
  for (const line of text.trim().split('\n').slice(1)) {
    const [memberId, amount] = line.split(',');
    pay(memberId, amount);
  }
}
