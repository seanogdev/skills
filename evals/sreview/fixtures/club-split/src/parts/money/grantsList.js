import { table } from '../../ui/table.js';
import { grantsTotal } from './grantsTotal.js';

export function grantsList(grants) {
  return table([...grants.map((item) => [item.source, item.season, item.total]), ['Total', grantsTotal(grants)]]);
}
