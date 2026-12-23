import { toPence } from '../money.js';

export function studioFee(booking) {
  return toPence(booking.hours * booking.studioRate);
}
