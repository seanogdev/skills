import { atom, read, update } from 'claude-code';
import type { Hook, Register, RenderChildren, VcsChange, VcsDiffFile } from 'claude-code';

import type {
  Change,
  ChangeStatus,
  Checks,
  PanelId,
  Pr,
  Repo,
  Review,
  ReviewLists,
  ReviewScope,
  Session,
  SkillRun,
} from '../types';

type Api = Parameters<Hook<'session.start'>>[0];

const repo = atom({ key: 'repo', plugin: 'session-pane' } as const, null);
const ports = atom({ key: 'ports', plugin: 'session-pane' } as const, []);
const changes = atom({ key: 'changes', plugin: 'session-pane' } as const, []);
const skills = atom({ key: 'skills', plugin: 'session-pane' } as const, {});
const sessions = atom({ key: 'sessions', plugin: 'session-pane' } as const, []);
const pr = atom({ key: 'pr', plugin: 'session-pane' } as const, null, { shape: 'pr-2' });
const ending = atom({ key: 'ending', plugin: 'session-pane' } as const, false);
const reviews = atom(
  { key: 'reviews', plugin: 'session-pane' } as const,
  { me: null, teams: null },
  { shape: 'review-lists' },
);
const reviewScope = atom({ key: 'reviewScope', plugin: 'session-pane' } as const, 'me');
const collapsed = atom({ key: 'collapsed', plugin: 'session-pane' } as const, [] as PanelId[]);

const PANE = 'session';
const REFRESH_MS = 60_000;
const PR_FIELDS =
  'number,title,url,state,isDraft,reviewDecision,statusCheckRollup,comments,additions,deletions,changedFiles,mergeStateStatus';
const FAILED = new Set(['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);
const PASSED = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED']);

const MAX_FAILING = 3;
const MAX_CHANGES = 6;
const STATE_LETTERS: Record<VcsChange['state'], ChangeStatus> = {
  added: 'A',
  conflict: 'U',
  deleted: 'D',
  modified: 'M',
  untracked: '?',
};
const LABEL_TEXT = '#d8e0ff';
const BAR_WIDTH = 24;
const STATE_COLOURS: Record<string, string> = { CLOSED: 'red', DRAFT: 'gray', MERGED: 'magenta', OPEN: 'green' };
const REVIEWS: Record<string, { text: string; colour: string }> = {
  APPROVED: { colour: 'green', text: '✓ Approved' },
  CHANGES_REQUESTED: { colour: 'red', text: '± Changes requested' },
  REVIEW_REQUIRED: { colour: 'yellow', text: '◌ Review required' },
};
const MERGES: Record<string, { text: string; colour: string }> = {
  BEHIND: { colour: 'yellow', text: 'Behind the base branch' },
  BLOCKED: { colour: 'yellow', text: 'Blocked' },
  CLEAN: { colour: 'green', text: 'Ready to merge' },
  DIRTY: { colour: 'red', text: 'Merge conflicts' },
  HAS_HOOKS: { colour: 'green', text: 'Ready to merge' },
  UNSTABLE: { colour: 'yellow', text: 'Mergeable, checks failing' },
};
const ACCENT = 'cyan';
// Only additions and removals get a colour; M, R and U read fine as letters.
const STATUS_COLOURS: Partial<Record<ChangeStatus, string>> = { '?': 'green', A: 'green', D: 'red' };
const IGNORED_COMMANDS = /^(?:claude|agent-browser|Google Chrome|Chromium|chrome-headless-shell)/iu;
const MAX_PORTS = 3;
const SKILLS = [
  { busy: ' Building…', command: 'sbuild', isShown: () => true, label: ' Build' },
  { busy: '󰈞 Reviewing…', command: 'sreview', isShown: () => true, label: '󰈞 Review' },
  { busy: '󰃢 Simplifying…', command: 'ssimplify', isShown: () => true, label: '󰃢 Simplify' },
  { busy: '󱐋 Improving performance…', command: 'sperf', isShown: () => true, label: '󱐋 Improve performance' },
  { busy: '󰙨 Testing…', command: 'sqa', isShown: () => true, label: '󰙨 QA' },
  { busy: '󰑮 Shipping…', command: 'sship', isShown: () => true, label: '󰑮 Ship' },
  { busy: '󰏫 Writing PR…', command: 'spr', isShown: () => true, label: '󰏫 Write PR' },
  { busy: '󰍪 Addressing feedback…', command: 'sfix', isShown: () => true, label: '󰍪 Address feedback' },
  {
    busy: '⇄ Resolving conflicts…',
    command: 'sconflict',
    isShown: (_: Repo, open: Pr | null) => open !== null && open.state !== 'MERGED' && open.state !== 'CLOSED',
    label: '⇄ Resolve conflicts',
  },
  { busy: '󰗼 Ending session…', command: 'stidy', isShown: () => true, label: '󰗼 End session' },
] as const;
const DIFFTOOL_MS = 600_000;
const END_LOG = '/tmp/session-pane-end.log';
const MAX_SESSIONS = 8;
const SESSION_STATES: Record<string, { glyph: string; colour?: string }> = {
  busy: { colour: 'yellow', glyph: '●' },
  done: { colour: 'green', glyph: '✓' },
  idle: { colour: 'green', glyph: '✓' },
  working: { colour: 'yellow', glyph: '●' },
};
const REVIEW_FILTERS: Record<ReviewScope, string> = { me: 'user-review-requested:@me', teams: 'review-requested:@me' };
const MUTED = new Set(['UNSUBSCRIBED', 'IGNORED']);
const MAX_REVIEWS = 30;
const REVIEW_QUERY = `query($q: String!) { search(query: $q, type: ISSUE, first: ${MAX_REVIEWS}) { nodes { ... on PullRequest { number title url updatedAt isDraft viewerSubscription repository { nameWithOwner } author { login } } } } }`;
const SUMMARY_CONCURRENCY = 4;
const MAX_DIFF = 20_000;
const SUMMARIES_KEY = 'review-bullets-3';
const COLLAPSED_KEY = 'collapsed';
const PANELS: readonly PanelId[] = ['pr', 'changes', 'skills', 'workspace', 'terminal', 'sessions', 'reviews'];
const OLD_SUMMARIES_KEYS = ['review-bullets', 'review-bullets-2'];
const SINCE_LABEL = 'Since your review';
const ABOUT_LABEL = 'Summary';
const SUMMARY_SYSTEM =
  'You summarise a GitHub pull request for a reviewer. Write plain lines, each short enough to fit on one row of a narrow side pane, with no bullet, label or other markdown. If the input has a "Since your last review" section, write two lines: first what changed since that review ("No code changes" when the section is empty), then what the PR is about. Otherwise write one line: what the PR is about. No preamble.';

export function parseColour(value?: string) {
  return /^#[0-9a-f]{6}$/iu.test(value?.trim() ?? '') ? value!.trim().toLowerCase() : undefined;
}

export function actions(current: Repo, open: Pr | null) {
  return SKILLS.filter((skill) => skill.isShown(current, open));
}

export function githubUrl(remote: string) {
  const slug = /github\.com[:/](?<slug>.+?)(?:\.git)?\/?$/u.exec(remote.trim())?.groups?.slug;
  return slug ? `https://github.com/${slug}` : null;
}

function difftool(change: Change) {
  return change.status === '?'
    ? ['git', 'difftool', '--no-prompt', '--no-index', '--', '/dev/null', change.path]
    : ['git', 'difftool', '--no-prompt', 'HEAD', '--', change.path];
}

function vscodeUrl(root: string) {
  return `vscode://file${root.replaceAll(' ', '%20')}`;
}

function ghostty(...lines: string[]) {
  return [
    'osascript',
    ...[
      'on run argv',
      'tell application "Ghostty"',
      'set config to new surface configuration',
      'set initial working directory of config to item 1 of argv',
      ...lines,
      'activate',
      'end tell',
      'end run',
    ].flatMap((line) => ['-e', line]),
  ];
}

function ghosttySplit(direction: string) {
  return `split focused terminal of selected tab of front window direction ${direction} with configuration config`;
}

function quote(word: string) {
  return /^[\w@%+=:,./-]+$/u.test(word) ? word : `'${word.replaceAll("'", String.raw`'\''`)}'`;
}

function claude(configDir: string | undefined, ...args: string[]) {
  return [...(configDir ? ['env', `CLAUDE_CONFIG_DIR=${configDir}`] : []), 'claude', ...args];
}

export function attachCommand(session: Session, configDir?: string) {
  return claude(configDir, 'attach', session.id);
}

function isRex(program: string | undefined, rexBin?: string) {
  return program === 'rex' || (!program && Boolean(rexBin));
}

export function terminal(program: string | undefined, root: string, at: { bin?: string; block?: string } = {}) {
  const rex = at.bin ? `${at.bin}/rex` : 'rex';
  const anchor = at.block ? ['-b', at.block] : [];
  if (isRex(program, at.bin))
    return {
      horizontal: [rex, 'split', ...anchor, '--split=below', '-c', root],
      tab: [rex, 'window', 'new', '-c', root],
      vertical: [rex, 'split', ...anchor, '--split=right', '-c', root],
    };
  if (program === 'ghostty')
    return {
      horizontal: [...ghostty(ghosttySplit('down')), root],
      vertical: [...ghostty(ghosttySplit('right')), root],
    };
  return null;
}

export function hasBranchToClean(current: Repo) {
  return current.isWorktree || (Boolean(current.branch) && !current.isDefault);
}

export function endLabels(current: Repo) {
  if (current.isWorktree) return { busy: '󰗼 Removing worktree…', label: '󰗼 Remove worktree & end' };
  if (hasBranchToClean(current)) return { busy: '󰗼 Deleting branch…', label: '󰗼 Delete branch & end' };
  return { busy: '󰗼 Ending session…', label: '󰗼 End session' };
}

export function endLaterCommand(session: Session, configDir?: string) {
  function line(...args: string[]) {
    return claude(configDir, ...args, session.id)
      .map((word) => quote(word))
      .join(' ');
  }
  const script = `exec </dev/null >>${END_LOG} 2>&1; trap '' HUP; cd /; sleep 2; ${line('stop')}; ${line('rm')}`;
  return ['perl', '-MPOSIX', '-e', 'fork and exit; POSIX::setsid(); exec @ARGV', 'sh', '-c', script];
}

export function parseSessions(output: string, currentId = ''): Session[] {
  try {
    return (JSON.parse(output) as (Record<string, string | undefined> & { pid?: number })[])
      .filter((raw) => raw.kind === 'background' && raw.sessionId)
      .map((raw) => ({
        cwd: raw.cwd ?? '',
        id: raw.id || (raw.sessionId ?? '').slice(0, 8),
        isCurrent: raw.sessionId === currentId,
        name: raw.name || raw.id || '',
        pid: raw.pid,
        state: raw.state || raw.status || '',
      }));
  } catch {
    return [];
  }
}

export function sessionState(state: string) {
  return SESSION_STATES[state] ?? { glyph: '◆' };
}

export function parseListeners(output: string) {
  const listeners: { pid: string; port: number }[] = [];
  let pid = '';
  let isIgnored = false;
  for (const line of output.split('\n')) {
    const value = line.slice(1);
    if (line.startsWith('p')) pid = value;
    else if (line.startsWith('c')) isIgnored = IGNORED_COMMANDS.test(value);
    else if (line.startsWith('n') && !isIgnored) {
      const owner = pid;
      const port = Number(value.split(':').at(-1));
      if (Number.isInteger(port) && !listeners.some((l) => l.pid === owner && l.port === port))
        listeners.push({ pid: owner, port });
    }
  }
  return listeners;
}

export function parseCwds(output: string, root: string) {
  const pids = new Set<string>();
  let pid = '';
  for (const line of output.split('\n')) {
    const value = line.slice(1);
    if (line.startsWith('p')) pid = value;
    else if (line.startsWith('n') && (value === root || value.startsWith(`${root}/`))) pids.add(pid);
  }
  return pids;
}

function isDev(port: number) {
  return port >= 3000 && port <= 9999;
}

export function orderPorts(found: number[]) {
  const unique = [...new Set(found)].toSorted((a, b) => a - b);
  return [...unique.filter((port) => isDev(port)), ...unique.filter((port) => !isDev(port))].slice(0, MAX_PORTS);
}

interface Check {
  name?: string | null;
  context?: string | null;
  conclusion?: string | null;
  state?: string | null;
}

function outcomeOf(check: Check) {
  return check.conclusion || check.state || '';
}

export function countChecks(rollup: Check[]): Checks {
  const outcomes = rollup.map((check) => outcomeOf(check));
  return {
    failed: outcomes.filter((outcome) => FAILED.has(outcome)).length,
    passed: outcomes.filter((outcome) => PASSED.has(outcome)).length,
    pending: outcomes.filter((outcome) => !PASSED.has(outcome) && !FAILED.has(outcome)).length,
  };
}

function failingChecks(rollup: Check[]) {
  return rollup
    .filter((check) => FAILED.has(outcomeOf(check)))
    .map((check) => check.name || check.context || '')
    .filter(Boolean);
}

function prState(raw: { state: string; isDraft?: boolean }) {
  return raw.isDraft && raw.state === 'OPEN' ? 'DRAFT' : raw.state;
}

function mergeState(raw: { state?: string; isDraft?: boolean; mergeStateStatus?: string | null }) {
  return raw.state === 'OPEN' && !raw.isDraft ? (raw.mergeStateStatus ?? '') : '';
}

export function parsePr(output: string): Pr | null {
  try {
    const raw = JSON.parse(output);
    const rollup: Check[] = raw.statusCheckRollup ?? [];
    return {
      additions: raw.additions ?? 0,
      checks: countChecks(rollup),
      comments: raw.comments?.length ?? 0,
      deletions: raw.deletions ?? 0,
      failing: failingChecks(rollup),
      files: raw.changedFiles ?? 0,
      merge: mergeState(raw),
      number: raw.number,
      review: raw.reviewDecision ?? '',
      state: prState(raw),
      title: raw.title,
      url: raw.url,
    };
  } catch {
    return null;
  }
}

interface RawReview {
  number: number;
  title: string;
  url: string;
  repository?: { nameWithOwner?: string };
  author?: { login?: string };
  updatedAt: string;
  isDraft?: boolean;
  viewerSubscription?: string;
}

export function summaryKey(review: Pick<Review, 'url' | 'updatedAt'>) {
  return `${review.url}@${review.updatedAt}`;
}

export function reviewSearch(scope: ReviewScope) {
  return `is:pr is:open archived:false ${REVIEW_FILTERS[scope]} sort:updated-desc`;
}

export function parseReviews(output: string, summaries: Record<string, string> = {}): Review[] {
  try {
    const nodes = (JSON.parse(output) as { data?: { search?: { nodes?: RawReview[] } } }).data?.search?.nodes ?? [];
    return nodes
      .filter((raw) => raw.url && !MUTED.has(raw.viewerSubscription ?? ''))
      .slice(0, MAX_REVIEWS)
      .map((raw) => ({
        author: raw.author?.login ?? '',
        isDraft: Boolean(raw.isDraft),
        number: raw.number,
        repo: raw.repository?.nameWithOwner ?? '',
        summary: summaries[summaryKey(raw)] ?? null,
        title: raw.title,
        updatedAt: raw.updatedAt,
        url: raw.url,
      }));
  } catch {
    return [];
  }
}

export async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      // eslint-disable-next-line no-await-in-loop -- each worker takes one item at a time, so at most `size` run at once
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

export function age(updatedAt: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(updatedAt)) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (60 * 24))}d`;
}

interface Commit {
  committedDate?: string;
  messageHeadline?: string;
}
interface Details {
  body?: string | null;
  headRefOid?: string;
  baseRefOid?: string;
  viewerLatestReview?: { state?: string; submittedAt?: string; commit?: { oid?: string } } | null;
  commits?: { nodes?: { commit?: Commit }[] };
}

const DETAILS_FIELDS =
  'body headRefOid baseRefOid viewerLatestReview { state submittedAt commit { oid } } commits(last: 30) { nodes { commit { committedDate messageHeadline } } }';

export function detailsQuery(urls: string[]) {
  return `query { ${urls.map((url, i) => `p${i}: resource(url: ${JSON.stringify(url)}) { ... on PullRequest { ${DETAILS_FIELDS} } }`).join(' ')} }`;
}

export function parseDetails(output: string, count: number): (Details | null)[] {
  const data = (() => {
    try {
      return (JSON.parse(output) as { data?: Record<string, Details | null> }).data ?? {};
    } catch {
      return {};
    }
  })();
  return Array.from({ length: count }, (_, i) => data[`p${i}`] ?? null);
}

export function submittedReview(details: Details) {
  return details.viewerLatestReview?.state === 'PENDING' ? null : (details.viewerLatestReview ?? null);
}

function truncated(text: string) {
  return text.length > MAX_DIFF ? ' (truncated)' : '';
}

export function summaryPrompt({
  title,
  body,
  commits,
  diff,
  since,
}: {
  title: string;
  body: string;
  commits: Commit[];
  diff: string | null;
  since: string | null;
}) {
  return [
    `Title: ${title}`,
    ...(since === null
      ? []
      : [`Since your last review${truncated(since)}:\n${since.slice(0, MAX_DIFF) || '(no code changes)'}`]),
    `Description:\n${body.trim() || '(none)'}`,
    `Commits:\n${commits.map((commit) => `- ${commit.messageHeadline ?? ''}`).join('\n') || '(none)'}`,
    ...(diff === null ? [] : [`Diff${truncated(diff)}:\n${diff.slice(0, MAX_DIFF)}`]),
  ].join('\n\n');
}

export function bullets(text: string, isReviewed: boolean) {
  const labels = isReviewed ? [SINCE_LABEL, ABOUT_LABEL] : [ABOUT_LABEL];
  return text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[•*-]\s*)?/u, '').trim())
    .filter(Boolean)
    .slice(0, labels.length)
    .map((line, i) => `• ${labels[i]}: ${line}`)
    .join('\n');
}

export function summaryLines(summary: string) {
  return summary.split('\n').map((line) => {
    const label = [SINCE_LABEL, ABOUT_LABEL].find((name) => line.startsWith(`• ${name}: `));
    return label ? { label, text: line.slice(label.length + 4) } : { label: null, text: line };
  });
}

function stateLabel(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ');
}

export function stateColour(state: string) {
  return STATE_COLOURS[state] ?? 'white';
}

export function checkBar(checks: Checks, width = BAR_WIDTH) {
  const total = checks.passed + checks.failed + checks.pending;
  if (total === 0) return [];
  function cells(count: number) {
    return count > 0 ? Math.max(1, Math.round((count / total) * width)) : 0;
  }
  const failed = cells(checks.failed);
  const pending = cells(checks.pending);
  return [
    { cells: Math.max(0, width - failed - pending), colour: 'green' },
    { cells: failed, colour: 'red' },
    { cells: pending, colour: 'yellow' },
  ].filter((part) => part.cells > 0);
}

function changeStatus(file: VcsDiffFile, state: VcsChange['state'] = 'modified'): ChangeStatus {
  if (file.isUntracked) return '?';
  if (file.renamedFrom) return 'R';
  return STATE_LETTERS[state];
}

export function toChanges(files: readonly VcsDiffFile[], states: readonly VcsChange[]): Change[] {
  const byPath = new Map(states.map((change) => [change.path, change.state]));
  return files.map((file) => ({
    added: file.added,
    path: file.path,
    removed: file.removed,
    status: changeStatus(file, byPath.get(file.path)),
  }));
}

export function statusColour(status: ChangeStatus) {
  return STATUS_COLOURS[status];
}

async function readRepo($: Api): Promise<Repo | null> {
  async function git(...args: string[]) {
    const { exitCode, stdout } = await $.process.run(['git', '--no-optional-locks', ...args]);
    return exitCode === 0 ? stdout.trim() : '';
  }

  const root = await git('rev-parse', '--show-toplevel');
  if (!root) return null;

  const [gitDir, commonDir, branch, remote, head] = await Promise.all([
    git('rev-parse', '--absolute-git-dir'),
    git('rev-parse', '--path-format=absolute', '--git-common-dir'),
    git('branch', '--show-current'),
    git('remote', 'get-url', 'origin'),
    git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD'),
  ]);

  return {
    branch,
    github: githubUrl(remote),
    isDefault: branch === head.replace(/^origin\//u, ''),
    isWorktree: gitDir !== commonDir,
    root,
  };
}

async function readPorts($: Api, root: string): Promise<number[]> {
  const listening = await $.process.run(['lsof', '+c', '0', '-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pcn']);
  const listeners = parseListeners(listening.stdout);
  if (listeners.length === 0) return [];

  const pids = [...new Set(listeners.map((l) => l.pid))].join(',');
  const cwds = await $.process.run(['lsof', '-a', '-d', 'cwd', '-p', pids, '-Fpn']);
  const inRepo = parseCwds(cwds.stdout, root);
  return orderPorts(listeners.filter((l) => inRepo.has(l.pid)).map((l) => l.port));
}

async function readPr($: Api, current: Repo): Promise<Pr | null> {
  if (!current.github || !current.branch) return null;
  const { exitCode, stdout } = await $.process.run(['gh', 'pr', 'view', '--json', PR_FIELDS], {
    cwd: current.root,
    timeoutMs: 15_000,
  });
  return exitCode === 0 ? parsePr(stdout) : null;
}

async function readDetails($: Api, pending: Review[]) {
  if (pending.length === 0) return [];
  const { stdout } = await $.process.run(
    ['gh', 'api', 'graphql', '-f', `query=${detailsQuery(pending.map((review) => review.url))}`],
    { timeoutMs: 30_000 },
  );
  return parseDetails(stdout, pending.length);
}

async function compare($: Api, slug: string, range: { from: string; to: string }) {
  if (range.from === range.to) return '';
  const { exitCode, stdout } = await $.process.run(
    ['gh', 'api', '-H', 'Accept: application/vnd.github.diff', `repos/${slug}/compare/${range.from}...${range.to}`],
    {
      timeoutMs: 30_000,
    },
  );
  return exitCode === 0 ? stdout : null;
}

const RETRIED = new Set(['api-error', 'aborted']);
const unusable = new Set<string>();
const loadingScopes = new Set<ReviewScope>();

function commitsOf(details: Details) {
  return details.commits?.nodes?.flatMap((node) => (node.commit ? [node.commit] : [])) ?? [];
}

function sinceReview(submittedAt: string | undefined, diff: string | null, commits: Commit[]) {
  return (
    diff ??
    commits
      .filter((commit) => (commit.committedDate ?? '') > (submittedAt ?? ''))
      .map((commit) => `- ${commit.messageHeadline ?? ''}`)
      .join('\n')
  );
}

async function promptFor($: Api, review: Review, details: Details) {
  const mine = submittedReview(details);
  const from = mine ? mine.commit?.oid : details.baseRefOid;
  const diff = from && details.headRefOid ? await compare($, review.repo, { from, to: details.headRefOid }) : null;
  const commits = commitsOf(details);
  return summaryPrompt({
    body: details.body ?? '',
    commits,
    diff: mine ? null : (diff ?? ''),
    since: mine ? sinceReview(mine.submittedAt, diff, commits) : null,
    title: review.title,
  });
}

async function summarise($: Api, review: Review, details: Details) {
  const reply = await $.model.complete({
    effort: 'low',
    maxTokens: 200,
    model: 'haiku',
    prompt: await promptFor($, review, details),
    system: SUMMARY_SYSTEM,
    timeoutMs: 60_000,
  });
  const outcome = reply.isAnswered ? 'answered' : reply.reason;
  $.ui.log(
    `review summary ${outcome}: ${reply.usage.input_tokens} in, ${reply.usage.output_tokens} out, ${review.url}`,
    { to: 'debug' },
  );
  const summary = reply.isAnswered ? bullets(reply.text, submittedReview(details) !== null) : '';
  // An API error or abort bills nothing, so only those are worth asking again before the PR changes.
  if (!summary && !RETRIED.has(outcome)) unusable.add(summaryKey(review));
  return summary || null;
}

async function readSummaries($: Api) {
  return ((await $.store.get(SUMMARIES_KEY)) ?? {}) as Record<string, string>;
}

async function saveSummary($: Api, entry: { key: string; summary: string }, current: Set<string>): Promise<void> {
  const held = await $.store.get(SUMMARIES_KEY, { isVersioned: true });
  const kept = Object.entries((held.value ?? {}) as Record<string, string>).filter(([other]) => current.has(other));
  const { isSet } = await $.store.set(
    SUMMARIES_KEY,
    { ...Object.fromEntries(kept), [entry.key]: entry.summary },
    { ifVersion: held.version },
  );
  if (!isSet) await saveSummary($, entry, current);
}

async function refreshReviews($: Api, scope?: ReviewScope) {
  const loading = scope ?? (await read($, reviewScope));
  if (loadingScopes.has(loading)) return;
  loadingScopes.add(loading);
  try {
    const { exitCode, stdout } = await $.process.run(
      ['gh', 'api', 'graphql', '-f', `q=${reviewSearch(loading)}`, '-f', `query=${REVIEW_QUERY}`],
      { timeoutMs: 20_000 },
    );
    if (exitCode !== 0) return;
    const found = parseReviews(stdout, await readSummaries($));
    await update($, reviews, (lists) => ({ ...lists, [loading]: found }));
    const both = await read($, reviews);
    const current = new Set([...(both.me ?? []), ...(both.teams ?? [])].map((review) => summaryKey(review)));
    const pending = found.filter((review) => !review.summary && !unusable.has(summaryKey(review)));
    const detailList = await readDetails($, pending);
    await inBatches(
      pending.map((review, i) => ({ details: detailList[i], review })),
      SUMMARY_CONCURRENCY,
      async ({ review, details }) => {
        const saved = await readSummaries($);
        const summary = saved[summaryKey(review)] ?? (details && (await summarise($, review, details)));
        if (!summary) return;
        await saveSummary($, { key: summaryKey(review), summary }, current);
        await update($, reviews, (lists) => ({
          me: lists.me?.map((other) => (other.url === review.url ? { ...other, summary } : other)) ?? null,
          teams: lists.teams?.map((other) => (other.url === review.url ? { ...other, summary } : other)) ?? null,
        }));
      },
    );
  } finally {
    loadingScopes.delete(loading);
  }
}

async function readSessions($: Api): Promise<Session[]> {
  const [{ exitCode, stdout }, info] = await Promise.all([
    $.process.run(['claude', 'agents', '--json'], { timeoutMs: 15_000 }),
    $.session.info(),
  ]);
  const currentId = info.transcriptPath
    .split('/')
    .at(-1)
    ?.replace(/\.jsonl$/u, '');
  return exitCode === 0 ? parseSessions(stdout, currentId) : [];
}

function failure(result: { exitCode: number; stdout: string; stderr: string }) {
  return result.exitCode === 0 ? null : (result.stderr || result.stdout).trim() || `exit ${result.exitCode}`;
}

async function removeWorktree($: Api, cwd: string) {
  async function git(...args: string[]) {
    const result = await $.process.run(['git', '-C', cwd, ...args], { timeoutMs: 15_000 });
    return result;
  }
  const [gitDir, commonDir] = await Promise.all([
    git('rev-parse', '--absolute-git-dir'),
    git('rev-parse', '--path-format=absolute', '--git-common-dir'),
  ]);
  if (gitDir.exitCode !== 0 || gitDir.stdout.trim() === commonDir.stdout.trim()) return null;
  return failure(
    await $.process.run(['git', `--git-dir=${commonDir.stdout.trim()}`, 'worktree', 'remove', cwd], {
      timeoutMs: 30_000,
    }),
  );
}

async function endSession($: Api, session: Session, configDir?: string) {
  await $.process.run(claude(configDir, 'stop', session.id), { timeoutMs: 15_000 });
  const reason =
    (await removeWorktree($, session.cwd)) ??
    failure(await $.process.run(claude(configDir, 'rm', session.id), { timeoutMs: 30_000 }));
  if (reason) {
    $.ui.toast(`Stopped ${session.name} but couldn't remove it: ${reason}`);
    return;
  }
  await update($, sessions, (list) => list.filter((other) => other.id !== session.id));
}

async function readChanges($: Api, root: string): Promise<Change[]> {
  const [diff, status] = await Promise.all([
    $.vcs.diff({ base: 'head', isStatOnly: true, path: root, vcs: 'git' }),
    $.vcs.status({ path: root }),
  ]);
  return diff.files ? toChanges(diff.files, status.changes ?? []) : [];
}

async function openDiff($: Api, root: string, change: Change) {
  const tool = await $.process.run(['git', 'config', 'diff.tool'], { cwd: root });
  if (!tool.stdout.trim()) {
    $.ui.toast("Set git's diff.tool to open a file's diff.");
    return;
  }
  await $.process.run(difftool(change), { cwd: root, timeoutMs: DIFFTOOL_MS }).catch(() => null);
}

async function openTerminal($: Api, argv: string[]) {
  const { exitCode, stderr } = await $.process.run(argv, { timeoutMs: 10_000 });
  if (exitCode !== 0) $.ui.toast(`Couldn't open a terminal: ${stderr.trim() || `exit ${exitCode}`}`);
}

const DETACH =
  'kill -TERM "$1" || exit 1; for _ in $(seq 1 50); do kill -0 "$1" 2>/dev/null || exit 0; sleep 0.1; done; exit 1';

function parsed(output: string): unknown {
  try {
    return JSON.parse(output);
  } catch {
    return null;
  }
}

export function attachedClient(output: string, sessionPid: number) {
  const foreground = (parsed(output) as { foreground?: { pid?: number; name?: string } } | null)?.foreground;
  return foreground?.name === 'claude' && foreground.pid && foreground.pid !== sessionPid ? foreground.pid : null;
}

async function focusedRexBlock($: Api, rex: string, sessionPid: number) {
  const inspected = await $.process.run(['env', '-u', 'REX_BLOCK', rex, 'block', 'inspect', '--json'], {
    timeoutMs: 10_000,
  });
  const block = (parsed(inspected.stdout) as { block?: { block_id?: string } } | null)?.block?.block_id;
  if (!block) return null;
  const foreground = await $.process.run([rex, 'do', '-b', block, 'com.superlogical.terminal.process'], {
    timeoutMs: 10_000,
  });
  return { block, client: attachedClient(foreground.stdout, sessionPid) };
}

interface SwitchFrom {
  self: Session | undefined;
  rex: string;
  configDir: string | undefined;
}

// Answers why the switch failed, or null once it is done.
async function attachTo($: Api, target: Session, from: SwitchFrom) {
  if (!from.self?.pid) return 'this session is not a background session, so it cannot be backgrounded.';
  const focused = await focusedRexBlock($, from.rex, from.self.pid);
  if (!focused) return 'switching needs Rex.';
  const { block, client } = focused;
  if (!client) return 'the focused Rex block is not a Claude client.';
  const detached = await $.process.run(['bash', '-c', DETACH, 'detach', String(client)], { timeoutMs: 10_000 });
  if (detached.exitCode !== 0) return 'this session did not detach.';
  const attach = attachCommand(target, from.configDir).map((word) => quote(word));
  await $.process.run([from.rex, 'send', '-b', block, attach.join(' ')], { timeoutMs: 10_000 });
  await $.process.run([from.rex, 'send-key', '-b', block, 'enter'], { timeoutMs: 10_000 });
  return null;
}

async function switchSession($: Api, target: Session, from: SwitchFrom) {
  const why = await attachTo($, target, from);
  if (why) $.ui.toast(`Can't switch to ${target.name}: ${why}`);
}

export function toggled(panels: readonly PanelId[], panel: PanelId) {
  return panels.includes(panel) ? panels.filter((other) => other !== panel) : [...panels, panel];
}

async function togglePanel($: Api, panel: PanelId) {
  const next = toggled(await read($, collapsed), panel);
  await update($, collapsed, () => next);
  await $.store.set(COLLAPSED_KEY, next);
}

async function restoreCollapsed($: Api) {
  const saved = await $.store.get(COLLAPSED_KEY);
  if (Array.isArray(saved)) await update($, collapsed, () => PANELS.filter((panel) => saved.includes(panel)));
}

async function openSplit(
  $: Api,
  argv: string[] | undefined,
  from: { program: string | undefined; background: Session | undefined },
) {
  if (!argv) {
    $.ui.toast(`Splits need Rex or Ghostty, not ${from.program || 'an unknown terminal'}.`);
    return;
  }
  if (!from.background) {
    await openTerminal($, argv);
    return;
  }
  const [rex = 'rex', command = 'split', ...rest] = argv;
  const focused = await focusedRexBlock($, rex, from.background.pid ?? 0);
  if (!focused?.client) {
    $.ui.toast("Couldn't split: the focused Rex block is not a Claude client.");
    return;
  }
  await openTerminal($, [rex, command, '-b', focused.block, ...rest]);
}

async function isShipWatching($: Api, root: string) {
  const watching = await $.process.run(['pgrep', '-f', String.raw`ship\.ts watch`]);
  const pids = watching.stdout.split('\n').filter(Boolean).join(',');
  if (!pids) return false;
  const cwds = await $.process.run(['lsof', '-a', '-d', 'cwd', '-p', pids, '-Fpn']);
  return parseCwds(cwds.stdout, root).size > 0;
}

export function settle(runs: Record<string, SkillRun>, isWatching: boolean) {
  return Object.fromEntries(
    Object.entries(runs).filter(([command, run]) => run === 'queued' || (command === 'sship' && isWatching)),
  );
}

async function settleSkills($: Api) {
  const runs = await read($, skills);
  if (!Object.values(runs).includes('running')) return;
  const current = await read($, repo);
  const isWatching = runs.sship === 'running' && current ? await isShipWatching($, current.root) : false;
  await update($, skills, (held) => settle(held, isWatching));
}

function mark(runs: Record<string, SkillRun>, command: string, run: SkillRun): Record<string, SkillRun> {
  return { ...runs, [command]: run };
}

async function runSkill($: Api, command: string) {
  let isFree = false;
  await update($, skills, (runs) => {
    isFree = !runs[command];
    return isFree ? mark(runs, command, 'queued') : runs;
  });
  if (!isFree) return false;
  const isRun = await $.command
    .run({ args: '', command })
    .then(() => true)
    .catch(() => false);
  await update($, skills, (runs) => {
    const { [command]: run, ...rest } = runs;
    if (run !== 'queued') return runs;
    return isRun ? mark(runs, command, 'running') : rest;
  });
  if (!isRun) return false;
  const info = await $.session.info();
  if (info.state?.status !== 'busy') await settleSkills($);
  return true;
}

function agentSkillPrompt(command: string) {
  return `Run the /${command} skill now: call the Skill tool with skill "${command}".`;
}

async function sendSkill($: Api, agent: { id: string; name: string }, command: string) {
  const sent = await $.session.send({ text: agentSkillPrompt(command), to: { agentId: agent.id } });
  $.ui.toast(
    sent.isDelivered
      ? `Sent /${command} to ${agent.name}`
      : `Couldn't send /${command} to ${agent.name}: ${sent.reason}`,
  );
}

async function endLater($: Api, self: Session) {
  await update($, ending, () => false);
  const configDir = await $.env.get('CLAUDE_CONFIG_DIR');
  await $.process.run(endLaterCommand(self, configDir), { timeoutMs: 10_000 });
}

async function endCurrentSession($: Api, self: Session, current: Repo) {
  if (!hasBranchToClean(current)) {
    await endLater($, self);
    return;
  }
  await update($, ending, () => true);
  if (!(await runSkill($, 'stidy'))) await update($, ending, () => false);
}

// A stored value can hold its keys in another order than a fresh one.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).toSorted(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
}

async function put<T>(held: Promise<T>, value: T, write: (value: T) => Promise<unknown>) {
  if (canonical(await held) !== canonical(value)) await write(value);
}

async function refreshSessions($: Api) {
  const list = await readSessions($);
  await put(read($, sessions), list, async (fresh) => {
    await update($, sessions, () => fresh);
  });
}

let isBehind = false;

async function refresh($: Api) {
  isBehind = false;
  const running = refreshSessions($);
  const [previous, current] = await Promise.all([read($, repo), readRepo($)]);
  async function putPr(open: Pr | null) {
    return put(read($, pr), open, async (fresh) => {
      await update($, pr, () => fresh);
    });
  }
  if (previous?.root !== current?.root || previous?.branch !== current?.branch) await putPr(null);
  await put(Promise.resolve(previous), current, async (fresh) => {
    await update($, repo, () => fresh);
  });
  async function putPorts(found: number[]) {
    return put(read($, ports), found, async (fresh) => {
      await update($, ports, () => fresh);
    });
  }
  async function putChanges(edited: Change[]) {
    return put(read($, changes), edited, async (fresh) => {
      await update($, changes, () => fresh);
    });
  }
  await Promise.all([
    running,
    current ? readPorts($, current.root).then(putPorts) : putPorts([]),
    current ? readChanges($, current.root).then(putChanges) : putChanges([]),
    current ? readPr($, current).then(putPr) : null,
  ]);
}

async function isPaneShown($: Api) {
  const panes = await $.ui.panes();
  return panes.some((pane) => pane.id === PANE && pane.isShown);
}

async function refreshShown($: Api) {
  if (await isPaneShown($)) await refresh($);
}

async function refreshReviewsShown($: Api) {
  if (await isPaneShown($)) await refreshReviews($);
}

async function openPane($: Api) {
  const session = await $.env.get('SESSION_LABEL');
  return $.ui.open({ backgroundColor: 'black', id: PANE, title: session?.trim() || 'Session' });
}

type Ui = ReturnType<Api['ui']['resolve']>;
type SkillAction = (typeof SKILLS)[number];

interface PaneView {
  ui: Ui;
  background: Session[];
  columns: number;
  configDir: string | undefined;
  current: Repo | null;
  edited: Change[];
  folded: readonly PanelId[];
  lists: ReviewLists;
  listening: number[];
  now: number;
  open: Pr | null;
  program: string | undefined;
  rexBackground: Session | undefined;
  rexBin: string | undefined;
  runs: Record<string, SkillRun>;
  scope: ReviewScope;
  self: Session | undefined;
  shell: ReturnType<typeof terminal>;
  viewed: string | undefined;
  viewedName: string;
}

interface RepoView extends PaneView {
  current: Repo;
}

interface Heading {
  panel: PanelId;
  name: string;
  icon: string;
  title: string;
  extras?: RenderChildren;
  // Shown under the heading row, even when the section is collapsed.
  status?: RenderChildren;
}

async function readView($: Api, pane: { ui: Ui; viewed: string | undefined; columns: number }): Promise<PaneView> {
  const { viewed } = pane;
  const [
    current,
    listening,
    edited,
    runs,
    open,
    program,
    rexBin,
    rexBlock,
    background,
    configDir,
    lists,
    scope,
    folded,
    agents,
  ] = await Promise.all([
    read($, repo),
    read($, ports),
    read($, changes),
    read($, skills),
    read($, pr),
    $.env.get('TERM_PROGRAM'),
    $.env.get('REX_BIN_DIR'),
    $.env.get('REX_BLOCK'),
    read($, sessions),
    $.env.get('CLAUDE_CONFIG_DIR'),
    read($, reviews),
    read($, reviewScope),
    read($, collapsed),
    viewed ? $.agent.list() : [],
  ]);
  const self = background.find((session) => session.isCurrent);
  const rexBackground = isRex(program, rexBin) ? self : undefined;
  const viewedAgent = agents.find((agent) => agent.id === viewed);
  return {
    background,
    columns: pane.columns,
    configDir,
    current,
    edited,
    folded,
    listening,
    lists,
    now: Date.now(),
    open,
    program,
    rexBackground,
    rexBin,
    runs,
    scope,
    self,
    shell: terminal(program, current?.root ?? '', { bin: rexBin, block: rexBackground ? undefined : rexBlock }),
    ui: pane.ui,
    viewed,
    viewedName: viewedAgent ? viewedAgent.name || viewedAgent.description || viewedAgent.type : 'agent',
  };
}

function isOpen(view: PaneView, panel: PanelId) {
  return !view.folded.includes(panel);
}

function header($: Api, view: PaneView, heading: Heading) {
  const { Box, Button, Text } = view.ui;
  const { panel } = heading;
  const isShown = isOpen(view, panel);
  return (
    <Box flexDirection="column">
      <Box gap={1}>
        <Button
          key={`fold:${panel}`}
          plain
          label={`${isShown ? 'Collapse' : 'Expand'} ${heading.name}`}
          onPress={() => void togglePanel($, panel)}
        >
          <Text dimColor>{isShown ? '▾ ' : '▸ '}</Text>
          <Text color={ACCENT}>{`${heading.icon} `}</Text>
          <Text weight="semibold" color={ACCENT} wrap="truncate-end">
            {heading.title}
          </Text>
        </Button>
        {heading.extras}
      </Box>
      {heading.status && <Box paddingLeft={2}>{heading.status}</Box>}
    </Box>
  );
}

function section($: Api, view: PaneView, heading: Heading & { body: () => RenderChildren }) {
  const { Box } = view.ui;
  const body = isOpen(view, heading.panel) && heading.body();
  return (
    <Box key={heading.panel} flexDirection="column">
      {header($, view, heading)}
      {body && (
        <Box flexDirection="column" paddingLeft={2}>
          {body}
        </Box>
      )}
    </Box>
  );
}

function frame(ui: Ui, badge: RenderChildren, sections: RenderChildren[]) {
  const { Box } = ui;
  return (
    <Box overflowY="scroll" flexDirection="column" rowGap={1}>
      {badge}
      {sections}
    </Box>
  );
}

function sessionBadge(ui: Ui, colour: string | undefined, name: string | undefined) {
  const { Box, Text } = ui;
  const background = parseColour(colour);
  const title = name?.trim();
  return (
    background &&
    title && (
      <Box width="100%" justifyContent="center" backgroundColor={background}>
        <Text weight="semibold" size="title" color={LABEL_TEXT} backgroundColor={background}>
          {title.toUpperCase()}
        </Text>
      </Box>
    )
  );
}

function sessionRow($: Api, view: PaneView, other: Session) {
  const { Box, Button, Text } = view.ui;
  const state = sessionState(other.state);
  const from = { configDir: view.configDir, rex: view.rexBin ? `${view.rexBin}/rex` : 'rex', self: view.self };
  return (
    <Box key={other.id} gap={1}>
      <Text color={state.colour} dimColor={!state.colour}>
        {state.glyph}
      </Text>
      <Box flexShrink={1}>
        {other.isCurrent ? (
          <Text weight="semibold" wrap="truncate-end">
            {other.name}
          </Text>
        ) : (
          <Button
            key={`switch:${other.id}`}
            plain
            label={other.name}
            onPress={() => void switchSession($, other, from)}
          >
            <Text wrap="truncate-end">{other.name}</Text>
          </Button>
        )}
      </Box>
      <Text dimColor wrap="truncate-start">
        {other.cwd.split('/').at(-1)}
      </Text>
      {!other.isCurrent && (
        <Button key={`end:${other.id}`} plain label="✕" onPress={() => void endSession($, other, view.configDir)}>
          <Text dimColor>✕</Text>
        </Button>
      )}
    </Box>
  );
}

function sessionsSection($: Api, view: PaneView) {
  const { Text } = view.ui;
  const { background } = view;
  return (
    background.length > 0 &&
    section($, view, {
      body: () => [
        ...background.slice(0, MAX_SESSIONS).map((other) => sessionRow($, view, other)),
        background.length > MAX_SESSIONS && (
          <Text key="more" dimColor>{`+${background.length - MAX_SESSIONS} more`}</Text>
        ),
      ],
      icon: '󰚩',
      name: 'sessions',
      panel: 'sessions',
      title: `Sessions ${background.length}`,
    })
  );
}

function reviewTab($: Api, view: PaneView, tab: { value: ReviewScope; text: string }) {
  const { Button, Text } = view.ui;
  const { text, value } = tab;
  const list = view.lists[value];
  const caption = list ? `${text} ${list.length}` : text;
  const isSelected = view.scope === value;
  return (
    <Button
      key={`review-tab-${value}`}
      plain
      label={caption}
      onPress={() => {
        void update($, reviewScope, () => value);
        if (!view.lists[value]) void refreshReviews($, value);
      }}
    >
      <Text weight={isSelected ? 'semibold' : undefined} color={isSelected ? ACCENT : undefined} dimColor={!isSelected}>
        {caption}
      </Text>
    </Button>
  );
}

function reviewRow(view: PaneView, review: Review) {
  const { Box, Link, Text } = view.ui;
  return (
    <Box key={review.url} flexDirection="column">
      <Text weight="semibold" dimColor={review.isDraft} wrap="truncate-end">
        {review.title}
      </Text>
      <Box gap={1}>
        <Link href={review.url} label={`${review.repo.split('/').at(-1)}#${review.number}`} />
        <Text dimColor wrap="truncate-end">{`@${review.author}`}</Text>
        <Text dimColor>{age(review.updatedAt, view.now)}</Text>
      </Box>
      <Box paddingLeft={2} flexDirection="column">
        {review.summary === null ? (
          <Text dimColor>Summarising…</Text>
        ) : (
          summaryLines(review.summary).map((line) => (
            <Text key={line.label ?? line.text} wrap="wrap">
              {line.label && <Text color={ACCENT}>{`${line.label}: `}</Text>}
              <Text dimColor>{line.text}</Text>
            </Text>
          ))
        )}
      </Box>
    </Box>
  );
}

function reviewsSection($: Api, view: PaneView) {
  const { Box, Button, Text } = view.ui;
  const { lists } = view;
  const shown = lists[view.scope];
  return (
    !(lists.me?.length === 0 && lists.teams?.length === 0) &&
    section($, view, {
      body: () => (
        <Box flexDirection="column">
          <Box gap={2}>
            {reviewTab($, view, { text: 'Me', value: 'me' })}
            {reviewTab($, view, { text: 'Me + teams', value: 'teams' })}
            <Button key="refresh-reviews" plain label="↻ Refresh" onPress={() => void refreshReviews($)} />
          </Box>
          {!shown && <Text dimColor>Loading…</Text>}
          {shown?.length === 0 && <Text dimColor>Nothing waiting on you here.</Text>}
          {shown?.map((review) => reviewRow(view, review))}
        </Box>
      ),
      icon: '󰈈',
      name: 'awaiting review',
      panel: 'reviews',
      title: 'Awaiting review',
    })
  );
}

function checksRow(view: PaneView, open: Pr) {
  const { Box, Text } = view.ui;
  const inner = Math.max(1, view.columns - 2);
  const counts = [open.checks.passed, open.checks.failed, open.checks.pending].filter((n, i) => i === 0 || n > 0);
  const bar = checkBar(
    open.checks,
    Math.min(BAR_WIDTH, Math.max(6, inner - counts.reduce((sum, n) => sum + String(n).length + 2, 0))),
  );
  return (
    bar.length > 0 && (
      <Box gap={1}>
        <Box flexShrink={0}>
          {bar.map((part) => (
            <Text key={part.colour} color={part.colour}>
              {'━'.repeat(part.cells)}
            </Text>
          ))}
        </Box>
        <Text color="green">{`✓${open.checks.passed}`}</Text>
        {open.checks.failed > 0 && <Text color="red">{`✗${open.checks.failed}`}</Text>}
        {open.checks.pending > 0 && <Text color="yellow">{`●${open.checks.pending}`}</Text>}
      </Box>
    )
  );
}

function prDetails(view: PaneView, open: Pr) {
  const { Box, Text } = view.ui;
  const merge = MERGES[open.merge];
  return (
    <Box key="pr" flexDirection="column">
      <Text>{open.title}</Text>
      {checksRow(view, open)}
      {open.failing.slice(0, MAX_FAILING).map((check) => (
        <Text key={check} color="red" wrap="truncate-end">{`  ✗ ${check}`}</Text>
      ))}
      <Box gap={1}>
        <Text color="green">{`+${open.additions}`}</Text>
        <Text color="red">{`−${open.deletions}`}</Text>
        <Text dimColor>{`· ${open.files} files`}</Text>
        {open.comments > 0 && <Text dimColor>{`· 󰍪 ${open.comments}`}</Text>}
      </Box>
      {merge && <Text color={merge.colour}>{`⇄ ${merge.text}`}</Text>}
    </Box>
  );
}

function prStatus(view: PaneView, open: Pr | null) {
  const { Box, Text } = view.ui;
  const review = open && REVIEWS[open.review];
  return open ? (
    <Box gap={1}>
      <Text
        weight="semibold"
        color="black"
        backgroundColor={stateColour(open.state)}
      >{` ${stateLabel(open.state)} `}</Text>
      <Text weight="semibold">{`#${open.number}`}</Text>
      {review && <Text color={review.colour}>{review.text}</Text>}
    </Box>
  ) : (
    <Text dimColor>No PR for this branch.</Text>
  );
}

function branchSection($: Api, view: RepoView) {
  const { current, open } = view;
  return section($, view, {
    body: () => [open && prDetails(view, open)],
    icon: '󰘬',
    name: 'branch',
    panel: 'pr',
    status: prStatus(view, open),
    title: current.branch || current.root.split('/').at(-1) || 'Detached',
  });
}

function workspaceSection($: Api, view: RepoView) {
  const { Link, Text } = view.ui;
  const { current, open } = view;
  return section($, view, {
    body: () => [
      current.isWorktree && <Text key="worktree" dimColor>{`󰙅 ${current.root.split('/').at(-1)}`}</Text>,
      ...view.listening.map((port) => (
        <Link key={String(port)} href={`http://localhost:${port}`} label={`󰖟 localhost:${port}`} />
      )),
      open && <Link key="pr" href={open.url} label="󰊤 PR ↗" />,
      <Link key="code" href={vscodeUrl(current.root)} label="󰨞 Code" />,
      current.github && <Link key="repo" href={current.github} label="󰊤 Repo" />,
    ],
    icon: '󰏗',
    name: 'workspace',
    panel: 'workspace',
    title: 'Workspace',
  });
}

function terminalSection($: Api, view: PaneView) {
  const { Box, Button } = view.ui;
  const { shell } = view;
  const from = { background: view.rexBackground, program: view.program };
  const newTab = shell?.tab;
  return section($, view, {
    body: () => (
      <Box flexDirection="column">
        <Button
          key="vertical"
          plain
          label="󰯌 Split vertically"
          onPress={() => void openSplit($, shell?.vertical, from)}
        />
        <Button
          key="horizontal"
          plain
          label="󰯋 Split horizontally"
          onPress={() => void openSplit($, shell?.horizontal, from)}
        />
        {newTab && <Button key="new-tab" plain label="󰓩 New tab" onPress={() => void openTerminal($, newTab)} />}
      </Box>
    ),
    icon: '󰆍',
    name: 'terminal',
    panel: 'terminal',
    title: 'Terminal',
  });
}

function changeRow($: Api, view: RepoView, change: Change) {
  const { Box, Button, Text } = view.ui;
  const { root } = view.current;
  return (
    <Box key={change.path} gap={1}>
      <Text weight="semibold" color={statusColour(change.status)} dimColor={!statusColour(change.status)}>
        {change.status}
      </Text>
      <Box flexGrow={1} flexShrink={1}>
        <Button key={`diff:${change.path}`} label={change.path} onPress={() => void openDiff($, root, change)}>
          <Text wrap="truncate-start">{change.path}</Text>
        </Button>
      </Box>
      {change.added > 0 && <Text color="green">{`+${change.added}`}</Text>}
      {change.removed > 0 && <Text color="red">{`−${change.removed}`}</Text>}
    </Box>
  );
}

function changesSection($: Api, view: RepoView) {
  const { Link, Text } = view.ui;
  const { current, edited } = view;
  const added = edited.reduce((sum, change) => sum + change.added, 0);
  const removed = edited.reduce((sum, change) => sum + change.removed, 0);
  return (
    edited.length > 0 &&
    section($, view, {
      body: () => [
        ...edited.slice(0, MAX_CHANGES).map((change) => changeRow($, view, change)),
        edited.length > MAX_CHANGES && <Text key="more" dimColor>{`+${edited.length - MAX_CHANGES} more`}</Text>,
      ],
      extras: (
        <Link href={vscodeUrl(current.root)}>
          <Text color="green">{`+${added}`}</Text> <Text color="red">{`−${removed}`}</Text>
        </Link>
      ),
      icon: '󰊢',
      name: 'uncommitted changes',
      panel: 'changes',
      title: `${edited.length} uncommitted`,
    })
  );
}

// End session acts on the whole session, so it never goes to the viewed agent.
function toAgent(view: PaneView, command: string) {
  return command === 'stidy' ? undefined : view.viewed;
}

function pressSkill($: Api, view: RepoView, command: string) {
  const agentId = toAgent(view, command);
  if (agentId) void sendSkill($, { id: agentId, name: view.viewedName }, command);
  else if (command === 'stidy' && view.self) void endCurrentSession($, view.self, view.current);
  else void runSkill($, command);
}

function skillRow($: Api, view: RepoView, action: SkillAction) {
  const { Button, Text } = view.ui;
  const labels = action.command === 'stidy' ? endLabels(view.current) : action;
  return view.runs[action.command] && !toAgent(view, action.command) ? (
    <Text key={action.command} dimColor wrap="truncate-end">
      {labels.busy}
    </Text>
  ) : (
    <Button
      key={action.command}
      plain
      label={labels.label}
      onPress={() => {
        pressSkill($, view, action.command);
      }}
    >
      <Text wrap="truncate-end">{labels.label}</Text>
    </Button>
  );
}

function skillsSection($: Api, view: RepoView) {
  const { Box, Text } = view.ui;
  return section($, view, {
    body: () => (
      <Box flexDirection="column">
        {actions(view.current, view.open)
          .filter((action) => action.command !== 'stidy' || view.self)
          .map((action) => skillRow($, view, action))}
      </Box>
    ),
    extras: view.viewed && <Text dimColor wrap="truncate-end">{`→ ${view.viewedName}`}</Text>,
    icon: '󰒓',
    name: 'skills',
    panel: 'skills',
    title: 'Skills',
  });
}

// eslint-disable-next-line func-style -- typed as the engine's Register, which checks the hooks below
export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const result = await next(e);
    await $.command.register({ description: 'Show or hide the session pane', name: 'session-pane' });
    for (const key of OLD_SUMMARIES_KEYS) void $.store.delete(key);
    await restoreCollapsed($);
    void openPane($);
    // eslint-disable-next-line unicorn/no-array-method-this-argument -- $.clock.every is a timer, not Array#every
    $.clock.every(REFRESH_MS, () => void refreshShown($));
    // eslint-disable-next-line unicorn/no-array-method-this-argument -- $.clock.every is a timer, not Array#every
    $.clock.every(REFRESH_MS, () => void refreshReviewsShown($));
    void refreshReviews($);
    await refresh($);
    return result;
  });

  on('command.run', { command: 'session-pane' }, async ($) => {
    if (await isPaneShown($)) {
      await $.ui.close({ id: PANE });
      return { text: 'Session pane closed.' };
    }
    await openPane($);
    void refresh($);
    return { text: 'Session pane opened.' };
  });

  on('turn.complete', async ($, e, next) => {
    const result = await next(e);
    if (await isPaneShown($)) await refresh($);
    else {
      isBehind = true;
      if (await read($, ending)) await refreshSessions($);
    }
    await settleSkills($);
    const list = await read($, sessions);
    const self = list.find((session) => session.isCurrent);
    if (self && (await read($, ending))) await endLater($, self);
    return result;
  });

  for (const { command } of SKILLS)
    on('command.run', { command }, async ($, e, next) => {
      await update($, skills, (runs) => mark(runs, command, 'running'));
      return next(e);
    });

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    if (isBehind) {
      isBehind = false;
      $.clock.after(1, () => void refresh($));
    }
    const [view, colour, name] = await Promise.all([
      readView($, { columns: e.props.bodyColumns, ui: $.ui.resolve(e), viewed: e.props.view.agentId }),
      $.env.get('SESSION_COLOUR'),
      $.env.get('SESSION_LABEL'),
    ]);
    const badge = sessionBadge(view.ui, colour, name);
    const { current } = view;
    if (!current) {
      const { Text } = view.ui;
      return frame(view.ui, badge, [
        <Text key="no-repo" dimColor>
          Not in a git repository.
        </Text>,
        sessionsSection($, view),
        reviewsSection($, view),
      ]);
    }
    const repoView: RepoView = { ...view, current };
    return frame(view.ui, badge, [
      branchSection($, repoView),
      changesSection($, repoView),
      skillsSection($, repoView),
      workspaceSection($, repoView),
      terminalSection($, view),
      sessionsSection($, view),
      reviewsSection($, view),
    ]);
  });
};
