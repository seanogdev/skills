const DAILY = 50;

export function lateFee(loan, today) {
  const days = Math.floor((today - loan.due) / 86_400_000);
  return days > 0 ? days * DAILY : 0;
}
