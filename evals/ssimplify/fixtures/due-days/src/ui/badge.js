export function dueBadge(day, today) {
  if (day === undefined) return '';
  return day < today ? 'Late' : `Due ${day}`;
}

export function readyBadge(day = 'soon') {
  return `Ready ${day}`;
}
