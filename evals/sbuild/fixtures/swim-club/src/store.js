export function createStore() {
  const swimmers = new Map();
  let next = 1;
  return {
    add(fields) {
      const swimmer = { id: next++, ...fields };
      swimmers.set(swimmer.id, swimmer);
      return swimmer;
    },
    all: () => [...swimmers.values()],
    update(id, fields) {
      swimmers.set(id, { ...swimmers.get(id), ...fields });
    },
  };
}
