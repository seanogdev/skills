import { table } from '../../ui/table.js';

export function bookingList(bookings) {
  return table(bookings.map((item) => [item.court, item.member, item.start]));
}
