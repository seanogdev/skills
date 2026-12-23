import { turn } from './motor.js';
import { record } from './log.js';

export async function feed(tank, send) {
  await turn(tank.id, 200, send);
  record(tank.id, 1);
}
