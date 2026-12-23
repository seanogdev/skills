export function vouchersTotal(vouchers) {
  return vouchers.reduce((sum, item) => sum + item.total, 0);
}
