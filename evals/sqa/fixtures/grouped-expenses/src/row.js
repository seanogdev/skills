import { money } from './money.js';

export function row(expense, user) {
  const amount = user.role === 'treasurer' ? `<input type="number" step="0.01" data-id="${expense.id}" value="${expense.amount}">` : money(expense.amount);
  return `<tr><td>${expense.label}</td><td>${amount}</td></tr>`;
}
