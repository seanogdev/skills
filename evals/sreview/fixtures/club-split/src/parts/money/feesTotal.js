export function feesTotal(fees) {
  return fees.reduce((sum, item) => sum + item.total, 0);
}
