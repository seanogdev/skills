const DAY = 24 * 60 * 60 * 1000;

// Both dates are 'YYYY-MM-DD'. Negative when `to` is before `from`.
export function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}
