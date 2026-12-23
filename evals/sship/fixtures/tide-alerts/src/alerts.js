import { tideTable } from './tides.js';

export function nextAlert(berth, now, leadMinutes = 45) {
  const turn = tideTable(berth.harbour).find((entry) => entry.at > now && entry.metres < berth.minDepth);
  return turn ? { at: turn.at - leadMinutes * 60_000, berth: berth.id, metres: turn.metres } : null;
}
