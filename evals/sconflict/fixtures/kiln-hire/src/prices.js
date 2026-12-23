const PER_KILO = { bisque: 1.2, glaze: 1.8 };

export function firingPrice(load) {
  return Math.round(load.kilos * PER_KILO[load.kind] * 100) / 100;
}
