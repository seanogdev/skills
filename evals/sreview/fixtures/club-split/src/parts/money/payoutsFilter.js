export function payoutsFilter(payouts, words) {
  return payouts.filter((item) => item.coach.includes(words) || item.month.includes(words));
}
