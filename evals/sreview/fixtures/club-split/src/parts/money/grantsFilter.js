export function grantsFilter(grants, words) {
  return grants.filter((item) => item.source.includes(words) || item.season.includes(words));
}
