export function invoicesFilter(invoices, words) {
  return invoices.filter((item) => item.number.includes(words) || item.member.includes(words));
}
