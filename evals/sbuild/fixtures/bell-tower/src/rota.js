export function ringersNeeded(practice) {
  const coming = practice.replies.filter((reply) => reply.answer === 'yes').length;
  return Math.max(0, practice.bells - coming);
}

export function nextPractice(practices, today) {
  return practices.filter((practice) => practice.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
}
