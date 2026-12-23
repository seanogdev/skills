const HOLD_HOURS = 48;

export function holdPlot(plot, person, now) {
  return { plot: plot.id, person: person.id, until: now + HOLD_HOURS * 3_600_000 };
}

export function isHeld(hold, now) {
  return hold.until > now;
}
