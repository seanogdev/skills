export function vouchersFilter(vouchers, words) {
  return vouchers.filter((item) => item.code.includes(words) || item.member.includes(words));
}
