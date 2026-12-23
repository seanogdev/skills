import { toPence } from '../money.js';

export function kilnFee(booking) {
  return toPence(booking.hours * booking.kilnRate);
}
