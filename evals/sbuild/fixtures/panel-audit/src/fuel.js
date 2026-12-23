export const fuelTotal = (sales) => sales.reduce((sum, sale) => sum + sale.litres, 0);

export const fuelOwed = (sales) => sales.filter((sale) => !sale.paid).reduce((sum, sale) => sum + sale.pence, 0);
