export function invoice(plot, { rate }) {
  return { plot: plot.id, total: plot.squareMetres * rate };
}
