import { loadBooking } from './bookings.js';
import { loadRoom } from './rooms.js';

export async function roomScreen(id, view) {
  try {
    view.show(await loadRoom(id));
  } catch (error) {
    view.fail(error.message);
  }
}

export async function bookingScreen(id, view) {
  const { data, error } = await loadBooking(id);
  if (error) return view.fail(error.message);
  view.show(data);
}
