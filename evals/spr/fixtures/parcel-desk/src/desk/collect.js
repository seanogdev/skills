import { release } from '../lockers.js';
import { text } from '../sms.js';

export async function collect(db, parcel) {
  await db.run('UPDATE parcels SET collected_at = ? WHERE id = ?', [Date.now(), parcel.id]);
  await release(parcel.locker);
  await text(parcel.owner, 'Your parcel was collected.');
}
