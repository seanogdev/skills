export function nextRinger(ringers, date) {
  const free = ringers.filter((ringer) => !ringer.away.includes(date));
  free.sort((a, b) => a.lastRang - b.lastRang);
  return free[0].name;
}
