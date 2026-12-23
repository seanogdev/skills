export function feesFilter(fees, words) {
  return fees.filter((item) => item.member.includes(words) || item.season.includes(words));
}
