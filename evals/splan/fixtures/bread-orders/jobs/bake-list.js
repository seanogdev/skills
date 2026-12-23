import { ordersFor, today } from '../src/orders.js';
import { print } from '../src/printer.js';

await print(await ordersFor(today()));
