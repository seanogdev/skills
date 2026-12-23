export function loadConfig(raw) {
  for (const tank of raw.tanks) {
    if (!Number.isInteger(tank.portions) || tank.portions < 1) throw new Error(`${tank.id}: portions`);
    if (!Array.isArray(tank.times) || tank.times.length === 0) throw new Error(`${tank.id}: times`);
  }
  return raw;
}
