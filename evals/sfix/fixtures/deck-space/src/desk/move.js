import { sailings, bookings } from '../store.js';

export function move(id, toSailingId) {
  const booking = bookings.get(id);
  const to = sailings.get(toSailingId);
  if (to.seats < booking.passengers) throw new Error('sailing full');
  sailings.get(booking.sailingId).seats += booking.passengers;
  to.seats -= booking.passengers;
  booking.sailingId = toSailingId;
}
