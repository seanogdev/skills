import { fuelOwed } from './fuel.js';

export const invoice = (boat) => ({ to: boat.owner, pence: boat.mooring + fuelOwed(boat.sales) });
