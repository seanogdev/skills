const PENCE = 800;

export function price(walkers) {
  return walkers.length * PENCE;
}

export function confirmation(booking) {
  return [
    `Dear ${booking.name},`,
    `You have ${booking.walkers.length} places on the ${booking.walk} walk.`,
    `That comes to ${price(booking.walkers)}p. Pay the leader on the day.`,
  ].join('\n');
}

export function reminder(booking) {
  return [
    `Dear ${booking.name},`,
    `The ${booking.walk} walk leaves tomorrow at ${booking.leaves}.`,
    'Bring boots and a waterproof.',
  ].join('\n');
}

export function roll(bookings) {
  return bookings
    .flatMap((booking) => booking.walkers.map((walker) => `${walker.name} (${booking.name})`))
    .sort()
    .join('\n');
}
