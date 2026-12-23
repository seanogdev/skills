export function depositsTotal(deposits) {
  return deposits.reduce((sum, item) => sum + item.total, 0);
}
