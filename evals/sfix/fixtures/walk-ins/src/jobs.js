export const jobs = new Map();

export function bookIn({ bike, customer }) {
  if (!customer.phone) throw new Error('phone required');
  const job = { id: jobs.size + 1, bike, customer, parts: [], status: 'open' };
  jobs.set(job.id, job);
  return job;
}
