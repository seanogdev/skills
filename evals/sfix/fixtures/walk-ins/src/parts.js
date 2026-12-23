import { jobs } from './jobs.js';

export function addPart(jobId, { name, price, quantity }) {
  jobs.get(jobId).parts.push({ name, price, quantity });
}
