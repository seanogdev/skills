// Rows come from the county's CSV: { name, email, lane }.
export function importSwimmers(store, rows) {
  for (const row of rows) store.add({ email: row.email.toLowerCase(), lane: row.lane, name: row.name });
}
