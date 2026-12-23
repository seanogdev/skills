import { toPence } from '../money.js';

export function clayFee(booking) {
  return toPence(booking.hours * booking.clayRate);
}
