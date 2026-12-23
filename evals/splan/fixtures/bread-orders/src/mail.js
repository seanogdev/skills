import { count } from './db.js';

const PLAN_LIMIT = 200;

export async function mail(to, subject, body) {
  if ((await count('mails', { day: new Date().toISOString().slice(0, 10) })) >= PLAN_LIMIT) return false;
  const response = await fetch(process.env.MAIL_URL, { method: 'POST', body: JSON.stringify({ to, subject, body }) });
  return response.ok;
}
