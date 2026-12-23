export function invoicesTotal(invoices) {
  return invoices.reduce((sum, item) => sum + item.total, 0);
}
