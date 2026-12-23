export function settle(entries) {
  const totals = new Map();
  for (const { packets, member } of entries) {
    totals.set(member, (totals.get(member) ?? 0) + packets);
  }
  return [...totals].filter(([, packets]) => packets !== 0);
}
