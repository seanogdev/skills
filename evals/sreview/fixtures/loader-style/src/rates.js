import { getJson } from './http.js';

export function loadRate(id) {
  return getJson(`/rates/${id}`);
}
