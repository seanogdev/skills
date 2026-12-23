import { daysBetween } from './dates.js';

export function isLate(loan, today) {
  if (!loan.due) return false;
  return daysBetween(loan.due, loan.returned ?? today) > 0;
}

export function openLoans(loans) {
  return loans.filter((loan) => !loan.returned);
}
