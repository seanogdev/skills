import { lateFee } from '../fees.js';

export function loanScreen(root, loan, today) {
  root.innerHTML = `<h1>${loan.toy}</h1><p>Fee: ${(lateFee(loan, today) / 100).toFixed(2)}</p>`;
}
