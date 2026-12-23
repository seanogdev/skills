import { cached } from './cache.js';
import { sailingsFrom } from './sailings.js';
import { clearance } from './tides.js';

export function departures({ port, day }) {
  return cached(`${port}:${day}`, 300, () => load(port, day));
}

async function load(port, day) {
  const rows = [];
  for (const sailing of await sailingsFrom(port, day)) {
    const metres = await clearance(sailing.berth, sailing.leaves);
    rows.push({ ...sailing, delayed: metres < sailing.draught });
  }
  return rows;
}
