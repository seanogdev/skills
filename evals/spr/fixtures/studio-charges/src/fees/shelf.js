import { toPence } from '../money.js';

export function shelfFee(booking) {
  return toPence(booking.hours * booking.shelfRate);
}
