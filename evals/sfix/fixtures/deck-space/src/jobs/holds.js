import { sailings, bookings } from '../store.js';

const HOLD_MS = 30 * 60 * 1000;

export function sweep(now = Date.now()) {
  for (const booking of bookings.values()) {
    if (booking.paid || now - booking.at < HOLD_MS) continue;
    sailings.get(booking.sailingId).seats += booking.passengers;
    bookings.delete(booking.id);
  }
}
