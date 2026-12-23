import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import nodePath from 'node:path';
import { promisify } from 'node:util';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload correctly; the sync-return overload it's flagging against is unreachable here
const run = promisify(execFile);

export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export async function git(args: string[], { raw = false } = {}): Promise<string> {
  const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
  return raw ? stdout : stdout.trim();
}

export async function gitWithInput(args: string[], input: string): Promise<string> {
  const child = spawn('git', args);
  let out = '';
  child.stdout.on('data', (chunk: Buffer) => {
    out += chunk.toString();
  });
  child.stdin.end(input);
  const [code] = (await once(child, 'close')) as [number | null];
  if (code !== 0) throw new Error(`git ${args.join(' ')} exited with ${code}`);
  return out.trim();
}

export async function attempt<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch {
    return undefined;
  }
}

export function errText(error: unknown): string {
  const x = error as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(error)).trim().split('\n')[0];
}

// A rejected push names its cause after the remote's notices and a hook's output, so the first line hides it.
export function errTail(error: unknown): string {
  const { stderr } = error as { stderr?: string };
  return stderr ? stderr.trim().split('\n').slice(-40).join('\n') : errText(error);
}

export const WATCH_HOURS = 3;
export const CI_START_MINUTES = 10;
export const MAX_ROUNDS = 3;
export const PR_ROUNDS = 2;

export const TEMPLATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'docs/PULL_REQUEST_TEMPLATE.md',
  'pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
];

// gh puts an attachment where the body references it, resolving the reference against each folder in turn, and
// appends the rest to the end of the body. Returns the files, given as absolute paths, that would be appended.
export function unplacedAttachments(body: string, folders: string[], files: string[]): string[] {
  const refs = [...body.matchAll(/\]\(\s*<?(?<link>[^)\s>]+)|\bsrc=["'](?<src>[^"']+)["']/gu)].map(
    (match) => match.groups?.link ?? match.groups?.src ?? '',
  );
  const placed = new Set(refs.flatMap((ref) => folders.map((folder) => nodePath.resolve(folder, ref))));
  return files.filter((file) => !placed.has(file));
}

export function pickBase(arg?: string, prBase?: string, originHead?: string): string | undefined {
  const fromArg = arg?.replace(/^origin\//u, '');
  return fromArg || prBase || originHead?.replace(/^(?:refs\/remotes\/)?origin\//u, '') || undefined;
}

export interface Change {
  path: string;
  status: string;
  hold?: 'secret' | 'rules';
}

const SECRET = [
  /(?:^|\/)\.env(?:\.(?!example$|sample$|template$)[^/]*)?$/u,
  /\.(?:pem|key|p12|pfx|keystore|jks)$/u,
  /(?:^|\/)id_(?:rsa|dsa|ecdsa|ed25519)$/u,
  /(?:^|\/)(?:credentials|secrets?)\.[^/]+$/u,
  /(?:^|\/)\.(?:npmrc|pypirc|netrc)$/u,
];

const RULES = [
  /^\.github\//u,
  /(?:^|\/)CODEOWNERS$/u,
  /(?:^|\/)(?:AGENTS|CLAUDE)(?:\.local)?\.md$/u,
  /(?:^|\/)\.claude\//u,
  /(?:^|\/)\.mcp\.json$/u,
  /^\.(?:husky|githooks)\//u,
  /^(?:lefthook(?:-local)?\.ya?ml|\.gitlab-ci\.yml|\.pre-commit-config\.yaml)$/u,
];

export function holdReason(path: string): Change['hold'] {
  if (SECRET.some((pattern) => pattern.test(path))) return 'secret';
  if (RULES.some((pattern) => pattern.test(path))) return 'rules';
  return undefined;
}

export function parseStatus(output: string): Change[] {
  const parts = output.split('\0').filter((part) => part !== '');
  const out: Change[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const status = parts[i].slice(0, 2);
    const path = parts[i].slice(3);
    if (/[RC]/u.test(status)) i += 1;
    const hold = holdReason(path);
    out.push(hold ? { hold, path, status } : { path, status });
  }
  return out;
}

export interface PrRef {
  owner: string;
  repo: string;
  number: number;
}

export function parsePrUrl(url: string): PrRef | undefined {
  const m = /^https:\/\/[^/]+\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<number>\d+)/u.exec(url);
  const g = m?.groups;
  return g ? { number: Number(g.number), owner: g.owner, repo: g.repo } : undefined;
}

export function isPrRef(arg: string): boolean {
  return /^#?\d+$/u.test(arg) || parsePrUrl(arg) !== undefined;
}

export interface Worktree {
  branch?: string;
  path: string;
}

export function parseWorktrees(porcelain: string): Worktree[] {
  return porcelain
    .split('\n\n')
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      const branch = lines.find((line) => line.startsWith('branch refs/heads/'))?.slice('branch refs/heads/'.length);
      return { branch, path: lines[0].replace(/^worktree /u, '') };
    });
}

// Beside the main checkout, named after it and the branch.
export function worktreePath(main: string, branch: string): string {
  return nodePath.join(nodePath.dirname(main), `${nodePath.basename(main)}-${branch.replaceAll('/', '-')}`);
}

export const QUERY = `query($o:String!,$r:String!,$n:Int!){viewer{login} repository(owner:$o,name:$r){pullRequest(number:$n){
  state mergeable headRefOid headRefName
  comments(last:100){nodes{author{__typename login} createdAt isMinimized noted:reactions(content:HOORAY){viewerHasReacted}}}
  reviews(last:100){nodes{author{__typename login} submittedAt body state isMinimized noted:reactions(content:HOORAY){viewerHasReacted}}}
  reviewThreads(last:100){nodes{isResolved comments(last:1){nodes{author{login} url}}}}
  head:commits(last:1){nodes{commit{committedDate statusCheckRollup{contexts(first:100){nodes{
    ... on CheckRun{name status conclusion}
    ... on StatusContext{context state}
  }}}}}}
}}}`;

type Author = { login: string; __typename?: string } | null;
type CheckContext = { name: string; status: string; conclusion: string | null } | { context: string; state: string };

// sfix leaves a 🎉 on an approval or thanks that asks for nothing.
interface Reacted {
  viewerHasReacted: boolean;
}

export interface GqlPr {
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  headRefOid: string;
  headRefName: string;
  comments: { nodes: { author: Author; createdAt: string; isMinimized: boolean; noted: Reacted }[] };
  reviews: {
    nodes: {
      author: Author;
      submittedAt: string | null;
      body: string;
      state: string;
      isMinimized: boolean;
      noted: Reacted;
    }[];
  };
  reviewThreads: { nodes: { isResolved: boolean; comments: { nodes: { author: Author; url: string }[] } }[] };
  head: {
    nodes: {
      commit: { committedDate: string; statusCheckRollup: { contexts: { nodes: CheckContext[] } } | null };
    }[];
  };
}

export interface PrFacts {
  state: GqlPr['state'];
  head: string;
  conflicting: boolean;
  failing: string[];
  pending: string[];
  unanswered: number;
  // Open threads whose last comment is mine: a reply that settled one did not resolve it, or one waits on a reviewer.
  unresolved: string[];
  deadline: number;
  startBy: number;
}

export interface WorkflowRun {
  name: string;
  status: string;
}

export interface CiFacts {
  runs: WorkflowRun[];
  pushedAt?: number;
}

const FAILED = new Set(['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);

type CheckState = 'failing' | 'pending' | 'passed' | 'skipped';

function checkState(context: CheckContext): { name: string; state: CheckState } {
  if ('name' in context) {
    if (context.status !== 'COMPLETED') return { name: context.name, state: 'pending' };
    if (context.conclusion === 'SKIPPED') return { name: context.name, state: 'skipped' };
    return {
      name: context.name,
      state: context.conclusion !== null && FAILED.has(context.conclusion) ? 'failing' : 'passed',
    };
  }
  if (context.state === 'PENDING' || context.state === 'EXPECTED') return { name: context.context, state: 'pending' };
  return { name: context.context, state: FAILED.has(context.state) ? 'failing' : 'passed' };
}

function checkNames(head: GqlPr['head']['nodes'][number]['commit'] | undefined, runs: WorkflowRun[]) {
  const checks = [
    ...(head?.statusCheckRollup?.contexts.nodes ?? []).map((context) => checkState(context)),
    ...runs
      .filter((workflowRun) => workflowRun.status !== 'completed')
      .map((workflowRun) => ({ name: workflowRun.name, state: 'pending' as const })),
  ];
  function names(state: CheckState): string[] {
    return [...new Set(checks.filter((check) => check.state === state).map((check) => check.name))].toSorted();
  }
  return { failing: names('failing'), passed: names('passed'), pending: names('pending') };
}

function countUnanswered(pr: GqlPr, me: string): number {
  function isMe(author: Author): boolean {
    return author?.login === me;
  }
  function fromPerson(author: Author): boolean {
    return !isMe(author) && author?.__typename !== 'Bot';
  }
  const lastReply =
    [
      ...pr.comments.nodes.filter((comment) => isMe(comment.author)).map((comment) => comment.createdAt),
      ...pr.reviews.nodes.flatMap((review) =>
        isMe(review.author) && review.submittedAt !== null ? [review.submittedAt] : [],
      ),
    ]
      .toSorted()
      .at(-1) ?? '';
  const comments = pr.comments.nodes.filter(
    (comment) =>
      fromPerson(comment.author) &&
      !comment.isMinimized &&
      !comment.noted.viewerHasReacted &&
      comment.createdAt > lastReply,
  );
  const reviews = pr.reviews.nodes.filter(
    (review) =>
      fromPerson(review.author) &&
      !review.isMinimized &&
      (review.submittedAt ?? '') > lastReply &&
      ((review.body.trim() !== '' && !review.noted.viewerHasReacted) || review.state === 'CHANGES_REQUESTED'),
  );
  const threads = pr.reviewThreads.nodes.filter(
    (thread) => !thread.isResolved && !isMe(thread.comments.nodes.at(-1)?.author ?? null),
  );
  return comments.length + reviews.length + threads.length;
}

function unresolvedThreads(pr: GqlPr, me: string): string[] {
  return pr.reviewThreads.nodes.flatMap((thread) => {
    const last = thread.comments.nodes.at(-1);
    return !thread.isResolved && last?.author?.login === me ? [last.url] : [];
  });
}

export interface ReviewRecord {
  reviewed: string[];
  lastReviewedCommit: string | null;
  // What `ship.ts review` last sent to a reviewer: a result is recorded for this commit, never for a later one.
  pending: { diffId: string; head: string } | null;
  rounds: number;
  // The commit QA was decided on: a pull request gets one QA run, and another after a fix for what it found.
  qa: string | null;
}

export const NO_REVIEWS: ReviewRecord = { lastReviewedCommit: null, pending: null, qa: null, reviewed: [], rounds: 0 };

function parsePending(pending: Partial<NonNullable<ReviewRecord['pending']>> | null | undefined) {
  const { diffId, head } = pending ?? {};
  return typeof diffId === 'string' && typeof head === 'string' ? { diffId, head } : null;
}

export function parseReviewRecord(json: unknown): ReviewRecord {
  if (typeof json !== 'object' || json === null) return NO_REVIEWS;
  const r = json as Partial<ReviewRecord>;
  return {
    lastReviewedCommit: typeof r.lastReviewedCommit === 'string' ? r.lastReviewedCommit : null,
    pending: parsePending(r.pending),
    qa: typeof r.qa === 'string' ? r.qa : null,
    reviewed: Array.isArray(r.reviewed) ? r.reviewed.filter((entry) => typeof entry === 'string') : [],
    rounds: typeof r.rounds === 'number' ? r.rounds : 0,
  };
}

export function addReview(
  record: ReviewRecord,
  { clean, diffId, head }: { clean: boolean; diffId: string; head: string },
): ReviewRecord {
  if (clean)
    return {
      ...record,
      lastReviewedCommit: head,
      pending: null,
      reviewed: [...new Set([...record.reviewed, diffId])],
      rounds: 0,
    };
  return { ...record, lastReviewedCommit: head, pending: null, rounds: record.rounds + 1 };
}

async function mergeTree(ours: string, theirs: string): Promise<string> {
  try {
    return await git(['merge-tree', '--write-tree', ours, theirs]);
  } catch (error) {
    // Status 1 means conflicts: the tree then holds conflict markers, and the diff shows their resolutions.
    const { code, stdout } = error as { code?: unknown; stdout?: unknown };
    if (code === 1 && typeof stdout === 'string') return stdout;
    throw error;
  }
}

// After the first review, review only the changes since the last one. Merge that commit into the newest base that
// HEAD contains, so that a merge of the base shows only its conflict resolutions.
export async function reviewRange(
  base: string,
  since: string | null,
): Promise<{ range: string; since: string | null }> {
  const head = await git(['rev-parse', 'HEAD']);
  const whole = { range: `origin/${base}...${head}`, since: null };
  const known = since !== null && (await attempt(async () => git(['rev-parse', '--verify', `${since}^{commit}`])));
  if (since === null || !known) return whole;
  const mergeBase = await git(['merge-base', `origin/${base}`, head]);
  const merged = await mergeTree(mergeBase, since);
  const tree = merged.split('\n')[0] ?? '';
  // Nothing changed since a review with findings: review the whole branch again.
  if (tree === (await git(['rev-parse', 'HEAD^{tree}']))) return whole;
  return { range: `${tree} ${head}`, since };
}

export function toPrFacts(pr: GqlPr, me: string, ci: CiFacts): PrFacts {
  const head = pr.head.nodes[0]?.commit;
  const pushedAt = ci.pushedAt ?? Math.floor(Date.parse(head?.committedDate ?? '') / 1000);
  const { failing, passed, pending } = checkNames(head, ci.runs);
  const started = failing.length + passed.length + pending.length > 0;
  return {
    conflicting: pr.mergeable === 'CONFLICTING',
    deadline: pushedAt + WATCH_HOURS * 3600,
    failing,
    head: pr.headRefOid,
    pending,
    startBy: started ? 0 : pushedAt + CI_START_MINUTES * 60,
    state: pr.state,
    unanswered: countUnanswered(pr, me),
    unresolved: unresolvedThreads(pr, me),
  };
}

export interface Facts {
  onBase: boolean;
  detached?: boolean;
  unheld: number;
  ahead: number;
  behindRemote: number;
  aheadOfRemote: number | null;
  // HEAD contains the newest base.
  baseMerged: boolean;
  diffId: string;
  // The user opened the pull request.
  mine: boolean;
  now: number;
  pr: PrFacts | null;
  review: ReviewRecord;
  skipReview?: boolean;
  maxRounds?: number;
  skipQa?: boolean;
}

// The file under references/ that says how to do each phase.
export const REFERENCES = {
  address: 'address.md',
  branch: 'commit.md',
  commit: 'commit.md',
  done: 'end.md',
  park: 'end.md',
  publish: 'publish.md',
  pull: 'commit.md',
  qa: 'qa.md',
  ready: 'end.md',
  review: 'review.md',
  stop: 'end.md',
  watch: 'watch.md',
} as const;

export type Phase = keyof typeof REFERENCES;

export function instructionsPath(phase: Phase): string {
  return nodePath.join(import.meta.dirname, '../references', REFERENCES[phase]);
}

export interface Decision {
  phase: Phase;
  reason: string;
  exit: 0 | 10 | 20;
}

function act(phase: Phase, reason: string): Decision {
  return { exit: 10, phase, reason };
}

function end(phase: Phase, reason: string): Decision {
  return { exit: 0, phase, reason };
}

function wait(reason: string): Decision {
  return { exit: 20, phase: 'watch', reason };
}

type Rule<T> = (facts: Facts, pr: T) => Decision | undefined;

// GitHub reads mergeability from the pushed head, so it reports a conflict until an unpushed merge of the base is pushed.
function resolvedLocally(facts: Facts): boolean {
  return facts.baseMerged && (facts.aheadOfRemote ?? 0) > 0;
}

function needsReview(facts: Facts): boolean {
  return !facts.skipReview && facts.diffId !== '' && !facts.review.reviewed.includes(facts.diffId);
}

function prRounds(facts: Facts): number {
  return Math.min(facts.maxRounds ?? MAX_ROUNDS, PR_ROUNDS);
}

const REVIEW = act('review', 'this diff has no clean local review');

function reviewBeforePublish(facts: Facts): Decision | undefined {
  const { rounds } = facts.review;
  if (!needsReview(facts)) return undefined;
  return rounds >= (facts.maxRounds ?? MAX_ROUNDS)
    ? end('park', `${rounds} review rounds without a clean review`)
    : REVIEW;
}

// Someone else's pull request gets only reviewed commits. What is already on it, its checks and reviewers cover.
function reviewBeforePush(facts: Facts): Decision | undefined {
  const { rounds } = facts.review;
  if (facts.mine || facts.aheadOfRemote === 0 || !needsReview(facts)) return undefined;
  return rounds >= prRounds(facts) ? act('publish', `${rounds} local review rounds on the fixes: push them`) : REVIEW;
}

// The user's own pull request is pushed first, so that its checks run during the review.
function reviewAfterPush(facts: Facts): Decision | undefined {
  return facts.mine && needsReview(facts) && facts.review.rounds < prRounds(facts) ? REVIEW : undefined;
}

const LOCAL_RULES: Rule<PrFacts | null>[] = [
  (_, pr) => (pr && pr.state !== 'OPEN' ? end('done', `the pull request is ${pr.state.toLowerCase()}`) : undefined),
  // Before 'nothing to ship': a detached HEAD on the base has no commits, though its branch can have some.
  (facts) =>
    facts.detached ? act('branch', 'HEAD is detached: switch back to the branch that holds the work') : undefined,
  (facts, pr) => (!pr && facts.unheld === 0 && facts.ahead === 0 ? end('stop', 'nothing to ship') : undefined),
  (facts) => (facts.onBase ? act('branch', 'the work is on the base branch') : undefined),
  (facts) => (facts.unheld > 0 ? act('commit', `${facts.unheld} uncommitted file(s)`) : undefined),
  (facts) =>
    facts.behindRemote > 0
      ? act('pull', `the remote branch has ${facts.behindRemote} commit(s) that HEAD does not`)
      : undefined,
  (facts, pr) =>
    pr?.conflicting && !resolvedLocally(facts) ? act('address', 'the pull request conflicts with the base') : undefined,
  (facts, pr) => (pr ? reviewBeforePush(facts) : reviewBeforePublish(facts)),
];

const PR_RULES: Rule<PrFacts>[] = [
  (facts) => (facts.aheadOfRemote === 0 ? undefined : act('publish', 'HEAD is not pushed')),
  (_, pr) => (pr.failing.length > 0 ? act('address', `failing checks: ${pr.failing.join(', ')}`) : undefined),
  (_, pr) => (pr.unanswered > 0 ? act('address', `${pr.unanswered} comment(s) or thread(s) with no reply`) : undefined),
  (facts) => reviewAfterPush(facts),
  (facts, pr) =>
    pr.pending.length > 0 && facts.now >= pr.deadline
      ? end('done', `checks still running ${WATCH_HOURS} hours after the last push`)
      : undefined,
  (_, pr) => (pr.pending.length > 0 ? wait(`checks running: ${pr.pending.join(', ')}`) : undefined),
  (facts, pr) =>
    facts.now < pr.startBy
      ? wait(`no check has run on the head yet: waiting up to ${CI_START_MINUTES} minutes after the push`)
      : undefined,
  (facts) =>
    !facts.skipQa && facts.review.qa === null
      ? act('qa', 'no QA decision yet: decide what QA the change needs')
      : undefined,
];

export function decide(facts: Facts): Decision {
  for (const rule of LOCAL_RULES) {
    const d = rule(facts, facts.pr);
    if (d) return d;
  }
  const { pr } = facts;
  if (!pr) return act('publish', 'no open pull request');
  for (const rule of PR_RULES) {
    const d = rule(facts, pr);
    if (d) return d;
  }
  const unreviewed =
    facts.mine && needsReview(facts)
      ? `. The last fixes have no clean local review after ${facts.review.rounds} rounds`
      : '';
  if (pr.unresolved.length > 0) {
    return end(
      'ready',
      `checks pass and every comment has a reply, but ${pr.unresolved.length} thread(s) with your reply last are not resolved${unreviewed}`,
    );
  }
  return end('ready', `checks pass and every comment has a reply: the pull request waits on a person${unreviewed}`);
}
