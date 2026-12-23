import { text } from '../text.js';
import { fuelDialog } from './fuel-dialog.js';

export const fuelButton = (sales) => `<button>${text('fuel.open')}</button>${fuelDialog(sales)}`;
