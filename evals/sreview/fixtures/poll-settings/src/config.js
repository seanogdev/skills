// Each site sets these for its own beds and pumps.
function minutes(name, fallback) {
  return Number(process.env[name] ?? fallback) * 60_000;
}

export const SOIL_EVERY = minutes('SOIL_EVERY_MINUTES', 10);
export const TANK_EVERY = minutes('TANK_EVERY_MINUTES', 30);
export const FROST_EVERY = minutes('FROST_EVERY_MINUTES', 15);
