# Review: car bookings

**src/bookings.js, `cancel`** (blocking)

Cancelling a booking with a car never gives its deck metres back, so the car deck fills up with cars
that are not coming. Add `sailings.get(booking.sailingId).deckMetres += booking.carMetres;` here.
