import { TANK_EVERY } from '../config.js';
import { every } from '../schedule.js';

export function watchTank(sensors, show) {
  return every(TANK_EVERY, async () => show('tank', await sensors.read('tank')));
}
