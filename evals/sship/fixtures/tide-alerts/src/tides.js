const tables = new Map();

export function loadTides(harbour, entries) {
  tables.set(
    harbour,
    entries.toSorted((a, b) => a.at - b.at),
  );
}

export function tideTable(harbour) {
  return tables.get(harbour) ?? [];
}
