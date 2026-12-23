export function grantsTotal(grants) {
  return grants.reduce((sum, item) => sum + item.total, 0);
}
