export function outdoorBeds(grower) {
  return grower.beds.filter((bed) => !bed.covered);
}
