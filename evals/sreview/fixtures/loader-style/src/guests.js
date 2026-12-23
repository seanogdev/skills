import { getJson } from './http.js';

export function loadGuest(id) {
  return getJson(`/guests/${id}`);
}
