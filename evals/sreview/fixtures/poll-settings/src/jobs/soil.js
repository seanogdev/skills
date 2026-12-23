import { SOIL_EVERY } from '../config.js';
import { every } from '../schedule.js';

export function watchSoil(sensors, show) {
  return every(SOIL_EVERY, async () => show('soil', await sensors.read('soil')));
}
