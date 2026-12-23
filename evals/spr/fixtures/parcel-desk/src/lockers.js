export async function release(locker) {
  const reply = await fetch(`http://lockers.example/${locker}/open`, { method: 'POST' });
  if (!reply.ok) throw new Error(`locker ${locker}: ${reply.status}`);
}
