export function refundsTotal(refunds) {
  return refunds.reduce((sum, item) => sum + item.total, 0);
}
