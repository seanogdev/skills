export function payoutsTotal(payouts) {
  return payouts.reduce((sum, item) => sum + item.total, 0);
}
