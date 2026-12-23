import { FROST_EVERY } from '../config.js';
import { every } from '../schedule.js';

export function watchFrost(sensors, show) {
  return every(FROST_EVERY, async () => show('frost', await sensors.read('frost')));
}
