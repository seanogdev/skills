export function finesFilter(fines, words) {
  return fines.filter((item) => item.member.includes(words) || item.reason.includes(words));
}
