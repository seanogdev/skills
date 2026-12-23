export function total(parcels) {
  return parcels.reduce((sum, parcel) => sum + parcel.grams, 0);
}
