const DAY = 86_400_000;

export function lateFee(loan, today) {
  const days = Math.round((Date.parse(today) - Date.parse(loan.due)) / DAY);
  return Math.min(days * 20, 500);
}
