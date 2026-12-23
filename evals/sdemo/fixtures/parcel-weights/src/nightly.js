import { total } from './weights.js';

export async function nightly(db) {
  const parcels = await db.parcels.all();
  await db.reports.save({ grams: total(parcels) });
}
