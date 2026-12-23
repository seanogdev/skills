export function finesTotal(fines) {
  return fines.reduce((sum, item) => sum + item.total, 0);
}
