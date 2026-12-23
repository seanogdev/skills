export function laneList(store, lane) {
  return store
    .all()
    .filter((swimmer) => swimmer.lane === lane)
    .map((swimmer) => swimmer.name)
    .sort();
}
