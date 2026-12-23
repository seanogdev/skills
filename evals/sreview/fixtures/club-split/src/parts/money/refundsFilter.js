export function refundsFilter(refunds, words) {
  return refunds.filter((item) => item.invoice.includes(words) || item.reason.includes(words));
}
