export function canRead(user, visit) {
  if (user.role === 'coordinator') return true;
  return visit.area === user.area && (!visit.private || visit.volunteer === user.id);
}
