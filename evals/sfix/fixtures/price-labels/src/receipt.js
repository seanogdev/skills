import { pounds } from './money.js';

export const receipt = (sale) => sale.items.map((item) => `${item.name} ${pounds(item.pence)}`).join('\n');
