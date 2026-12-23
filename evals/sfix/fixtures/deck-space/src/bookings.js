import { sailings, bookings } from './store.js';

export function book(sailingId, { passengers, email }) {
  const sailing = sailings.get(sailingId);
  if (sailing.seats < passengers) throw new Error('sailing full');
  sailing.seats -= passengers;
  const booking = { id: crypto.randomUUID(), sailingId, passengers, email, paid: false, at: Date.now() };
  bookings.set(booking.id, booking);
  return booking;
}

export function cancel(id) {
  const booking = bookings.get(id);
  sailings.get(booking.sailingId).seats += booking.passengers;
  bookings.delete(id);
}
