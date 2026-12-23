import { confirmation, reminder, roll } from './tickets.js';

export function booked(booking, post) {
  post(booking.email, confirmation(booking));
}

export function dayBefore(bookings, post, print) {
  for (const booking of bookings) post(booking.email, reminder(booking));
  print(roll(bookings));
}
