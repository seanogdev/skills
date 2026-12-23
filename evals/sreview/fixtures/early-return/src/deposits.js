export const deposit = (toys) => toys.reduce((sum, toy) => sum + (toy.value > 3000 ? 1000 : 0), 0);
