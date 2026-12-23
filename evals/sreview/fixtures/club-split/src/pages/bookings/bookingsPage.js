import { bookingList } from '../../parts/bookings/bookingList.js';
import { bookingsLocked } from '../../parts/bookings/bookingsLocked.js';

export function bookingsPage(club) {
  return club.plan.bookings ? bookingList(club.bookings) : bookingsLocked(club);
}
