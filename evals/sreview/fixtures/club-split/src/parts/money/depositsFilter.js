export function depositsFilter(deposits, words) {
  return deposits.filter((item) => item.member.includes(words) || item.court.includes(words));
}
