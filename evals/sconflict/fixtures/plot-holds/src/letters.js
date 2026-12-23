export function offerLetter(person, plot) {
  return [`Dear ${person.name},`, `Plot ${plot.id} is free.`].join('\n');
}
