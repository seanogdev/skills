import { bookings } from './store.js';

export const manifest = (sailingId) =>
  [...bookings.values()].filter((booking) => booking.sailingId === sailingId && booking.paid);
