import { litres } from '../format/litres.js';
import { fuelTotal } from '../fuel.js';
import { text } from '../text.js';

export const fuelDialog = (sales) => `<dialog>${text('fuel.sold')}: ${litres(fuelTotal(sales))}</dialog>`;
