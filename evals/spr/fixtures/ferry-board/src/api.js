export async function loadSailings(fetch) {
  const reply = await fetch('/sailings');
  return reply.json();
}
