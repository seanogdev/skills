import { getJson } from './http.js';

export async function loadBooking(id) {
  try {
    return { data: await getJson(`/bookings/${id}`) };
  } catch (error) {
    return { error };
  }
}
