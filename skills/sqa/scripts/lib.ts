export const PREFIX = 'sqa-';

// The open sessions this skill named, from `agent-browser session list --json`.
export function sqaSessions(listing: string): string[] {
  const parsed = JSON.parse(listing) as { data?: { sessions?: unknown } };
  const sessions = parsed.data?.sessions;
  if (!Array.isArray(sessions)) throw new TypeError(`no sessions in agent-browser's listing: ${listing.slice(0, 200)}`);
  return sessions.filter((name): name is string => typeof name === 'string' && name.startsWith(PREFIX));
}

// The sessions of one run: `sqa-<run>` and `sqa-<run>-<group>`. A hyphen in the run id could match another run's group.
export function runSessions(open: string[], run: string | undefined): string[] {
  if (run === undefined || !/^[a-z0-9]+$/iu.test(run)) {
    throw new TypeError(
      `pass the run id from your session names, letters and digits only: sqa-<run>-<group>. Open: ${open.join(', ') || 'none'}. ` +
        'Close a session of yours with another name by itself: agent-browser --session <name> close',
    );
  }
  return open.filter((name) => name === PREFIX + run || name.startsWith(`${PREFIX}${run}-`));
}
