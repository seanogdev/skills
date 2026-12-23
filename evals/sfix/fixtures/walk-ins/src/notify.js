export function readyMessage(job) {
  const phone = job.customer.phone.replaceAll(' ', '');
  return { to: phone, text: `${job.bike} is ready to collect` };
}
