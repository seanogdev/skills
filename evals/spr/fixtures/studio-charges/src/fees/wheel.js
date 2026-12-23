import { toPence } from '../money.js';

export function wheelFee(booking) {
  return toPence(booking.hours * booking.wheelRate);
}
