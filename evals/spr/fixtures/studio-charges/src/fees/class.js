import { toPence } from '../money.js';

export function classFee(booking) {
  return toPence(booking.hours * booking.classRate);
}
