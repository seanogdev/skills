import { isLate } from './loans.js';

const pounds = (pence) => `£${(pence / 100).toFixed(2)}`;

export function receipt(loan, tool, today) {
  const lines = [tool.name, `Deposit held: ${pounds(tool.deposit)}`];
  if (isLate(loan, today)) lines.push('Returned late: please see the desk');
  return lines.join('\n');
}
