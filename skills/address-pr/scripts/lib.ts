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

export function die(prog: string, msg: string): never {
  throw new DieError(`${prog}: ${msg}`);
}

// No shell, so a body or an id never gets a chance to be parsed as one.
export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export function errText(e: unknown): string {
  const x = e as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(e)).trim().split('\n')[0];
}

export interface Feedback {
  author?: string;
  body: string;
  id: string;
  isBot: boolean;
  url: string;
  userVotes: string[];
}

export interface Thread {
  commentCount: number;
  comments: { author?: string; body: string; databaseId: number; id: string; url: string }[];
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
  const firstMine = comments.findIndex((c) => c.author === me);
  const latest = comments.findLast((c) => c.author !== me);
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

export const OUTCOMES = ['fixed', 'declined', 'out-of-scope', 'asked', 'outdated', 'settled'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Decision {
  id: string;
  outcome: Outcome;
  body?: string;
  label?: string;
  commit?: string;
}

export type Action =
  | { kind: 'thread-reply'; id: string; databaseId: number; body: string }
  | { kind: 'comment'; body: string; answers: string[]; ids: string[] }
  | { kind: 'vote'; id: string; subject: string; content: 'THUMBS_UP' | 'THUMBS_DOWN' }
  | { kind: 'resolve'; id: string }
  | { kind: 'hide'; id: string; url: string; answered?: true };

type Target = { type: 'thread'; item: Thread } | { type: 'comment'; item: Feedback };

function find(f: Fetched, id: string): Target | undefined {
  const thread = f.threads.find((t) => t.id === id);
  if (thread) return { item: thread, type: 'thread' };
  const item = [...f.reviews, ...f.conversation].find((c) => c.id === id);
  return item && { item, type: 'comment' };
}

export const SHA = '{sha}';

function decisionErrors(d: Decision, target: Target): string[] {
  const body = d.body?.trim() ?? '';
  const replied = body !== '';
  const settled = d.outcome === 'settled';
  const isOutdatedThread = target.type === 'thread' && target.item.isOutdated;
  const needsLabel = target.type === 'comment' && replied;
  const linksSha = body.includes(SHA);
  const rules: [boolean, string][] = [
    [!OUTCOMES.includes(d.outcome), `outcome must be one of ${OUTCOMES.join(', ')}`],
    [settled === replied, settled ? 'a settled item gets no reply' : 'needs a body'],
    [d.outcome === 'outdated' && !isOutdatedThread, 'only an outdated thread can be outdated'],
    [needsLabel && !d.label?.trim(), 'a reply to a review body or conversation comment needs a label'],
    [
      linksSha !== Boolean(d.commit),
      linksSha ? `the body links ${SHA} but gives no commit` : `gives a commit but the body has no ${SHA} to link it`,
    ],
  ];
  return rules.filter(([broken]) => broken).map(([, message]) => message);
}

export function validateDecisions(f: Fetched, decisions: unknown): string[] {
  if (!Array.isArray(decisions)) return ['decisions must be a JSON array'];
  const seen = new Set<string>();
  return (decisions as Decision[]).flatMap((d, i) => {
    const at = `#${i} (${d?.id})`;
    const target = find(f, d?.id);
    if (!target) return [`${at}: no unresolved thread, review body or conversation comment has this id`];
    const errors = decisionErrors(d, target);
    if (seen.has(d.id)) errors.unshift('a second decision for the same id');
    seen.add(d.id);
    return errors.map((e) => `${at}: ${e}`);
  });
}

export function commitLink(repo: string, short: string, full: string): string {
  return `[${short}](https://github.com/${repo}/commit/${full})`;
}

function vote(d: Decision, item: Thread | Feedback): 'THUMBS_UP' | 'THUMBS_DOWN' | undefined {
  if (item.userVotes.length > 0) return undefined;
  if (d.outcome === 'fixed' || d.outcome === 'out-of-scope') return 'THUMBS_UP';
  if (d.outcome === 'declined' && item.isBot) return 'THUMBS_DOWN';
  return undefined;
}

export const RE_LINE = /^- Re \[[^\]]*\]\((?<url>\S+?)\)/gmu;

export function answeredUrls(body: string): string[] {
  return [...body.matchAll(RE_LINE)].map((m) => m.groups!.url);
}

function threadClose(d: Decision, t: Thread): Action | undefined {
  if (t.isResolved) {
    return {
      content: d.outcome === 'declined' ? 'THUMBS_DOWN' : 'THUMBS_UP',
      id: d.id,
      kind: 'vote',
      subject: t.seenId!,
    };
  }
  return d.outcome === 'asked' ? undefined : { id: d.id, kind: 'resolve' };
}

// links maps each commit a decision names to its markdown link.
export function planActions(f: Fetched, decisions: Decision[], links: Map<string, string>): Action[] {
  function fill(d: Decision): string {
    return (d.commit ? d.body!.replaceAll(SHA, links.get(d.commit)!) : d.body!).trim();
  }
  const replies: Action[] = [];
  const votes: Action[] = [];
  const closes: Action[] = [];
  const grouped: string[] = [];
  const answers: string[] = [];
  const answerIds: string[] = [];
  const hidden = new Set<string>();

  for (const d of decisions) {
    const target = find(f, d.id)!;
    const { item } = target;
    const replied = d.outcome !== 'settled';
    if (target.type === 'thread') {
      if (replied) {
        replies.push({ body: fill(d), databaseId: target.item.comments[0].databaseId, id: d.id, kind: 'thread-reply' });
      }
      const close = threadClose(d, target.item);
      if (close) closes.push(close);
    } else {
      if (replied) {
        grouped.push(`- Re [${d.label!.trim()}](${target.item.url}): ${fill(d)}`);
        answers.push(target.item.url);
        answerIds.push(d.id);
      }
      if (d.outcome !== 'asked') {
        closes.push({ id: d.id, kind: 'hide', url: target.item.url });
        hidden.add(target.item.url);
      }
    }
    const content = vote(d, item);
    const subject = target.type === 'thread' ? target.item.comments[0].id : target.item.id;
    if (content) votes.push({ content, id: d.id, kind: 'vote', subject });
  }

  if (grouped.length > 0) replies.push({ answers, body: grouped.join('\n'), ids: answerIds, kind: 'comment' });

  const stillOpen = new Set([...f.reviews, ...f.conversation].map((c) => c.url).filter((u) => !hidden.has(u)));
  const settledReplies: Action[] = f.conversation
    .filter((c) => c.author === f.me && !c.isBot && !hidden.has(c.url))
    .filter((c) => {
      const urls = answeredUrls(c.body);
      return urls.length > 0 && urls.every((u) => !stillOpen.has(u));
    })
    .map((c) => ({ answered: true, id: c.id, kind: 'hide', url: c.url }));

  return [...replies, ...votes, ...closes, ...settledReplies];
}

// Writes that can run together: the replies, then what closes or votes on each item, then the old
// reply comments that nothing open is left for.
export function rounds(actions: Action[]): Action[][] {
  function isReply(a: Action): boolean {
    return a.kind === 'thread-reply' || a.kind === 'comment';
  }
  function isAnswered(a: Action): boolean {
    return a.kind === 'hide' && a.answered === true;
  }
  const replies = actions.filter((a) => isReply(a));
  const answered = actions.filter((a) => isAnswered(a));
  const rest = actions.filter((a) => !isReply(a) && !isAnswered(a));
  return [replies, rest, answered].filter((r) => r.length > 0);
}

// The id or url of each item whose reply failed, so nothing closes it without an answer.
export function unanswered(failed: Action[]): { ids: Set<string>; urls: Set<string> } {
  const ids = new Set<string>();
  const urls = new Set<string>();
  for (const a of failed) {
    if (a.kind === 'thread-reply') ids.add(a.id);
    if (a.kind === 'comment') {
      for (const u of a.answers) urls.add(u);
      for (const id of a.ids) ids.add(id);
    }
  }
  return { ids, urls };
}

export function blocked(a: Action, skip: { ids: Set<string>; urls: Set<string> }): boolean {
  if (a.kind === 'hide') return skip.urls.has(a.url) || skip.ids.has(a.id);
  return a.kind !== 'comment' && skip.ids.has(a.id);
}

export async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = Array.from({ length: items.length });
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next;
      next += 1;
      // eslint-disable-next-line no-await-in-loop -- each worker takes one item at a time, so at most `limit` run at once
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => worker()));
  return out;
}

// A reply comment posted this pass is hidden once nothing it answers stays open.
export function hidesNewComment(action: Extract<Action, { kind: 'comment' }>, actions: Action[]): boolean {
  const hidden = new Set(actions.flatMap((a) => (a.kind === 'hide' ? [a.url] : [])));
  return action.answers.every((u) => hidden.has(u));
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

export type ChecksState = 'none' | 'pending' | 'failed' | 'passed';

export function checksState(checks: Check[]): ChecksState {
  if (checks.length === 0) return 'none';
  if (checks.some((c) => c.bucket === 'pending')) return 'pending';
  if (checks.some((c) => c.bucket === 'fail' || c.bucket === 'cancel')) return 'failed';
  return 'passed';
}
