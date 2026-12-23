import { watchFrost } from './jobs/frost.js';
import { watchSoil } from './jobs/soil.js';
import { watchTank } from './jobs/tank.js';

export function start(sensors, show) {
  const stops = [watchSoil(sensors, show), watchTank(sensors, show), watchFrost(sensors, show)];
  return () => stops.forEach((stop) => stop());
}
