import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload correctly; the sync-return overload it's flagging against is unreachable here
const run = promisify(execFile);

export class DieError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'DieError';
  }
}

export function die(program: string, message: string): never {
  throw new DieError(`${program}: ${message}`);
}

// No shell, so a body or an id never gets a chance to be parsed as one.
export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export async function git(args: string[]): Promise<string> {
  const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export function errText(error: unknown): string {
  const x = error as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(error)).trim().split('\n')[0];
}

export interface PrTarget {
  number: number;
  owner: string;
  repo: string;
}

// A PR number or github.com url names its PR without a `gh pr view` round trip. For a number, gh fills
// {owner} and {repo} in from the checkout, as `gh pr view` would.
export function prTarget(arg: string | undefined): PrTarget | undefined {
  if (arg === undefined) return undefined;
  if (/^#?\d+$/u.test(arg)) return { number: Number(arg.replace('#', '')), owner: '{owner}', repo: '{repo}' };
  const groups = /^https:\/\/github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<number>\d+)/u.exec(arg)?.groups;
  return groups && { number: Number(groups.number), owner: groups.owner, repo: groups.repo };
}

// Only -F fills a placeholder in, and only -f keeps a name like "123" a string.
export function ghField(key: string, value: string): string[] {
  return [/^\{(?:owner|repo)\}$/u.test(value) ? '-F' : '-f', `${key}=${value}`];
}

export interface Feedback {
  author?: string;
  body: string;
  id: string;
  isBot: boolean;
  // A review's verdict. A conversation comment has none.
  state?: string;
  url: string;
  userVotes: string[];
}

export interface Thread {
  commentCount: number;
  comments: { author?: string; body: string; databaseId: number; id: string; isBot: boolean; url: string }[];
  id: string;
  isBot: boolean;
  isOutdated: boolean;
  isResolved: boolean;
  line: number | null;
  path: string;
  seenId?: string;
  userVotes: string[];
}

// A resolved thread comes back only for a reviewer reply after my first comment that I have not
// reacted to. Returns that reply's id.
export function unseenReplyId(
  me: string,
  comments: { author?: string; id: string; reacted: boolean }[],
): string | undefined {
  const firstMine = comments.findIndex((comment) => comment.author === me);
  const latest = comments.findLast((comment) => comment.author !== me);
  if (firstMine === -1 || !latest || latest.reacted) return undefined;
  return comments.indexOf(latest) > firstMine ? latest.id : undefined;
}

export interface Fetched {
  base: string;
  conversation: Feedback[];
  me: string;
  number: number;
  pr: string;
  repo: string;
  reviews: Feedback[];
  threads: Thread[];
}

export const OUTCOMES = ['fixed', 'declined', 'out-of-scope', 'asked', 'outdated', 'settled', 'noted'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Decision {
  id: string;
  outcome: Outcome;
  body?: string;
  label?: string;
  commit?: string;
}

// HOORAY marks a noted comment as dealt with. A 👍 can't, because one the user left means they agree with the feedback.
export type Reaction = 'THUMBS_UP' | 'THUMBS_DOWN' | 'HOORAY';

export type Action =
  | { kind: 'thread-reply'; id: string; databaseId: number; body: string }
  | { kind: 'comment'; body: string; ids: string[] }
  | { kind: 'vote'; id: string; subject: string; content: Reaction }
  | { kind: 'resolve'; id: string }
  // after: on an earlier reply comment, the items it answers that this pass closes; it waits on their hides.
  | { kind: 'hide'; id: string; after?: string[] };

type Target = { type: 'thread'; item: Thread } | { type: 'comment'; item: Feedback };

function find(fetched: Fetched, id: string): Target | undefined {
  const thread = fetched.threads.find((candidate) => candidate.id === id);
  if (thread) return { item: thread, type: 'thread' };
  const item = [...fetched.reviews, ...fetched.conversation].find((feedback) => feedback.id === id);
  return item && { item, type: 'comment' };
}

export const SHA = '{sha}';

const SILENT = new Set<Outcome>(['settled', 'noted']);
// A comment with one of these stays visible.
const VISIBLE = new Set<Outcome>(['asked', 'noted']);

function notedErrors(target: Target): string[] {
  if (target.type === 'thread' || target.item.isBot) {
    return ["only a person's review body or conversation comment can be noted"];
  }
  return target.item.state === 'CHANGES_REQUESTED' ? ['a review that requests changes needs a reply'] : [];
}

function targetErrors({ outcome }: Decision, target: Target): string[] {
  if (outcome === 'outdated' && !(target.type === 'thread' && target.item.isOutdated)) {
    return ['only an outdated thread can be outdated'];
  }
  return outcome === 'noted' ? notedErrors(target) : [];
}

function decisionErrors(decision: Decision, target: Target): string[] {
  const body = decision.body?.trim() ?? '';
  const replied = body !== '';
  const silent = SILENT.has(decision.outcome);
  const needsLabel = target.type === 'comment' && replied;
  const linksSha = body.includes(SHA);
  const rules: [boolean, string][] = [
    [!OUTCOMES.includes(decision.outcome), `outcome must be one of ${OUTCOMES.join(', ')}`],
    [silent === replied, silent ? `a ${decision.outcome} item gets no reply` : 'needs a body'],
    [needsLabel && !decision.label?.trim(), 'a reply to a review body or conversation comment needs a label'],
    [
      linksSha !== Boolean(decision.commit),
      linksSha ? `the body links ${SHA} but gives no commit` : `gives a commit but the body has no ${SHA} to link it`,
    ],
  ];
  return [...rules.filter(([broken]) => broken).map(([, message]) => message), ...targetErrors(decision, target)];
}

export function validateDecisions(fetched: Fetched, decisions: unknown): string[] {
  if (!Array.isArray(decisions)) return ['decisions must be a JSON array'];
  const seen = new Set<string>();
  return (decisions as Decision[]).flatMap((decision, index) => {
    const at = `#${index} (${decision?.id})`;
    const target = find(fetched, decision?.id);
    if (!target) return [`${at}: no unresolved thread, review body or conversation comment has this id`];
    const errors = decisionErrors(decision, target);
    if (seen.has(decision.id)) errors.unshift('a second decision for the same id');
    seen.add(decision.id);
    return errors.map((error) => `${at}: ${error}`);
  });
}

export function commitLink(repo: string, short: string, full: string): string {
  return `[${short}](https://github.com/${repo}/commit/${full})`;
}

function vote(decision: Decision, item: Thread | Feedback): Reaction | undefined {
  if (decision.outcome === 'noted') return 'HOORAY';
  if (item.userVotes.length > 0) return undefined;
  if (decision.outcome === 'fixed' || decision.outcome === 'out-of-scope') return 'THUMBS_UP';
  if (decision.outcome === 'declined' && item.isBot) return 'THUMBS_DOWN';
  return undefined;
}

export const RE_LINE = /^- Re \[[^\]]*\]\((?<url>\S+?)\)/gmu;

export function answeredUrls(body: string): string[] {
  return [...body.matchAll(RE_LINE)].map((match) => match.groups!.url);
}

function threadClose(decision: Decision, thread: Thread): Action | undefined {
  if (thread.isResolved) {
    return {
      content: decision.outcome === 'declined' ? 'THUMBS_DOWN' : 'THUMBS_UP',
      id: decision.id,
      kind: 'vote',
      subject: thread.seenId!,
    };
  }
  return decision.outcome === 'asked' ? undefined : { id: decision.id, kind: 'resolve' };
}

// links maps each commit a decision names to its markdown link.
export function planActions(fetched: Fetched, decisions: Decision[], links: Map<string, string>): Action[] {
  function fill(decision: Decision): string {
    return (decision.commit ? decision.body!.replaceAll(SHA, links.get(decision.commit)!) : decision.body!).trim();
  }
  const replies: Action[] = [];
  const votes: Action[] = [];
  const closes: Action[] = [];
  const grouped: string[] = [];
  const answerIds: string[] = [];
  const hidden = new Map<string, string>();

  for (const d of decisions) {
    const target = find(fetched, d.id)!;
    const { item } = target;
    const replied = !SILENT.has(d.outcome);
    if (target.type === 'thread') {
      if (replied) {
        replies.push({ body: fill(d), databaseId: target.item.comments[0].databaseId, id: d.id, kind: 'thread-reply' });
      }
      const close = threadClose(d, target.item);
      if (close) closes.push(close);
    } else {
      if (replied) {
        grouped.push(`- Re [${d.label!.trim()}](${target.item.url}): ${fill(d)}`);
        answerIds.push(d.id);
      }
      if (!VISIBLE.has(d.outcome)) {
        closes.push({ id: d.id, kind: 'hide' });
        hidden.set(target.item.url, d.id);
      }
    }
    const content = vote(d, item);
    const subject = target.type === 'thread' ? target.item.comments[0].id : target.item.id;
    if (content) votes.push({ content, id: d.id, kind: 'vote', subject });
  }

  if (grouped.length > 0) replies.push({ body: grouped.join('\n'), ids: answerIds, kind: 'comment' });

  const stillOpen = new Set(
    [...fetched.reviews, ...fetched.conversation].map((feedback) => feedback.url).filter((url) => !hidden.has(url)),
  );
  const settledReplies: Action[] = fetched.conversation
    .filter((feedback) => feedback.author === fetched.me && !feedback.isBot && !hidden.has(feedback.url))
    .filter((feedback) => {
      const urls = answeredUrls(feedback.body);
      return urls.length > 0 && urls.every((url) => !stillOpen.has(url));
    })
    .map((feedback) => ({
      after: answeredUrls(feedback.body).flatMap((url) => hidden.get(url) ?? []),
      id: feedback.id,
      kind: 'hide',
    }));

  return [...replies, ...votes, ...closes, ...settledReplies];
}

// Writes that can run together: the replies, then what closes or votes on each item, then the old
// reply comments that nothing open is left for.
export function rounds(actions: Action[]): Action[][] {
  function isReply(action: Action): boolean {
    return action.kind === 'thread-reply' || action.kind === 'comment';
  }
  function isAnswered(action: Action): boolean {
    return action.kind === 'hide' && action.after !== undefined;
  }
  const replies = actions.filter((action) => isReply(action));
  const answered = actions.filter((action) => isAnswered(action));
  const rest = actions.filter((action) => !isReply(action) && !isAnswered(action));
  return [replies, rest, answered].filter((round) => round.length > 0);
}

// The id of each item left open: its reply or its close failed, so nothing that waits on it goes ahead.
export function leftOpen(failed: Action[]): Set<string> {
  const ids = new Set<string>();
  for (const a of failed) {
    if (a.kind === 'thread-reply' || a.kind === 'hide') ids.add(a.id);
    if (a.kind === 'comment') for (const id of a.ids) ids.add(id);
  }
  return ids;
}

export function blocked(action: Action, open: Set<string>): boolean {
  if (action.kind === 'hide' && action.after) return action.after.some((id) => open.has(id));
  return action.kind !== 'comment' && open.has(action.id);
}

export async function pool<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = Array.from({ length: items.length });
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next;
      next += 1;
      // eslint-disable-next-line no-await-in-loop -- each worker takes one item at a time, so at most `limit` run at once
      out[i] = await work(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => worker()));
  return out;
}

// A reply comment posted this pass is hidden once nothing it answers stays open.
export function hidesNewComment(action: Extract<Action, { kind: 'comment' }>, actions: Action[]): boolean {
  const hidden = new Set(actions.flatMap((other) => (other.kind === 'hide' ? [other.id] : [])));
  return action.ids.every((id) => hidden.has(id));
}

export interface Check {
  bucket: 'pass' | 'fail' | 'pending' | 'skipping' | 'cancel';
  link: string;
  name: string;
  workflow: string;
}

export function jobOf(link: string): { runId?: number; jobId?: number } {
  const m = /\/actions\/runs\/(?<run>\d+)(?:\/job\/(?<job>\d+))?/u.exec(link);
  return m ? { jobId: m.groups!.job ? Number(m.groups!.job) : undefined, runId: Number(m.groups!.run) } : {};
}

export function isFailing(check: Check): boolean {
  return check.bucket === 'fail' || check.bucket === 'cancel';
}

export type ChecksState = 'none' | 'pending' | 'failed' | 'passed';

export function checksState(checks: Check[]): ChecksState {
  if (checks.length === 0) return 'none';
  if (checks.some((check) => check.bucket === 'pending')) return 'pending';
  if (checks.some((check) => isFailing(check))) return 'failed';
  return 'passed';
}
