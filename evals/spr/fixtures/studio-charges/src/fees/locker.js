import { toPence } from '../money.js';

export function lockerFee(booking) {
  return toPence(booking.hours * booking.lockerRate);
}
