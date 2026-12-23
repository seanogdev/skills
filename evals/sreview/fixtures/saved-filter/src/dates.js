export function rangeFor(option, now = new Date()) {
  const days = { today: 0, week: 6, month: 29 }[option];
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  return { from: from.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
}
