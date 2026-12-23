import { kilnFee } from './fees/kiln.js';
import { glazeFee } from './fees/glaze.js';
import { shelfFee } from './fees/shelf.js';
import { wheelFee } from './fees/wheel.js';
import { classFee } from './fees/class.js';
import { studioFee } from './fees/studio.js';
import { clayFee } from './fees/clay.js';
import { lockerFee } from './fees/locker.js';

export function total(booking) {
  return [kilnFee, glazeFee, shelfFee, wheelFee, classFee, studioFee, clayFee, lockerFee].reduce((sum, part) => sum + part(booking), 0);
}
