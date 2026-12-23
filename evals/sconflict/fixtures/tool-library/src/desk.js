import { lateFee } from './late-fees.js';

export function returnTool(loan, today) {
  return { ...loan, fee: lateFee(loan, today), returned: today };
}
