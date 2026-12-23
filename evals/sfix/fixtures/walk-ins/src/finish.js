import { jobs } from './jobs.js';
import { readyMessage } from './notify.js';

export async function finish(id, sms) {
  const job = jobs.get(id);
  await sms(readyMessage(job));
  job.status = 'ready';
}
