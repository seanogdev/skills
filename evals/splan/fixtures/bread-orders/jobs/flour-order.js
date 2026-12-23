import { mail } from '../src/mail.js';
import { ordersFor, tomorrow } from '../src/orders.js';

const GRAMS = { rye: 620, white: 540, seeded: 580 };

const orders = await ordersFor(tomorrow());
const kilos = {};
for (const { loaves } of orders) {
  for (const { kind, count } of loaves) kilos[kind] = (kilos[kind] ?? 0) + (GRAMS[kind] * count) / 1000;
}
await mail(process.env.MILL_EMAIL, 'Flour for the morning van', JSON.stringify(kilos));
