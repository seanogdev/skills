export function manifest(bookings) {
  return bookings.map(({ name, seats }) => `${name}: ${seats}`).join('\n');
}
