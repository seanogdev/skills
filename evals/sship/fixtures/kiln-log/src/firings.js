export function coolingHours(firing) {
  return (firing.openedAt - firing.peakAt) / 3_600_000;
}
