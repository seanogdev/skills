import { table } from '../../ui/table.js';
import { finesTotal } from './finesTotal.js';

export function finesList(fines) {
  return table([...fines.map((item) => [item.member, item.reason, item.total]), ['Total', finesTotal(fines)]]);
}
