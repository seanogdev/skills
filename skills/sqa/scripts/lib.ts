export const PREFIX = 'sqa-';

// The open sessions this skill named, from `agent-browser session list --json`.
export function sqaSessions(listing: string): string[] {
  const parsed = JSON.parse(listing) as { data?: { sessions?: unknown } };
  const sessions = parsed.data?.sessions;
  if (!Array.isArray(sessions)) throw new TypeError(`no sessions in agent-browser's listing: ${listing.slice(0, 200)}`);
  return sessions.filter((name): name is string => typeof name === 'string' && name.startsWith(PREFIX));
}
