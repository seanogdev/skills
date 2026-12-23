import { getJson } from './http.js';

export function loadRoom(id) {
  return getJson(`/rooms/${id}`);
}
