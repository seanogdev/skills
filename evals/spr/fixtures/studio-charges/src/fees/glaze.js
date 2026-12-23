import { toPence } from '../money.js';

export function glazeFee(booking) {
  return toPence(booking.hours * booking.glazeRate);
}
