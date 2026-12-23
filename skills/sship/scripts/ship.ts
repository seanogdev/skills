#!/usr/bin/env node
// One command for each phase of /sship. Reads git and GitHub. The only state is the review record, in the
// user's cache folder: each diff that passed a local review, so that each new diff gets one.
// Usage:
//   ship.ts next [base] [--skip-local-review] [--review-rounds <n>] [--skip-qa]
//                                                       the phase to do now and the path of its instructions, as JSON; exit 10 act, 20 wait, 0 end
//   ship.ts publish <base> [--title <t> --body-file <f> [--attach <file#alt>]...] push, open or edit the PR, wait for GitHub to show HEAD
//   ship.ts review [base] [--clean [--nits] | --found <n>]  the range to review; record the result
//   ship.ts qa [base] [--again]                         record that QA was decided on HEAD, or ask for it again
//   ship.ts watch [base] [interval] [loop options]      poll GitHub until the phase is no longer watch; exit 0
//   ship.ts worktree <PR> [--path <dir>]                the checkout of an open PR's branch, reused or added

import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import {
  addReview,
  attempt,
  decide,
  errTail,
  errText,
  gh,
  git,
  gitWithInput,
  instructionsPath,
  isPrRef,
  NO_REVIEWS,
  parsePrUrl,
  parseReviewRecord,
  parseWorktrees,
  parseStatus,
  pickBase,
  QUERY,
  reviewRange,
  TEMPLATES,
  toPrFacts,
  unplacedAttachments,
  worktreePath,
} from './lib.ts';
import type { Facts, GqlPr, PrFacts, PrRef, ReviewRecord, WorkflowRun } from './lib.ts';

function die(message: string): never {
  console.error(`ship.ts: ${message}`);
  process.exit(1);
}

interface ViewedPr {
  url: string;
  number: number;
  state: string;
  headRefOid: string;
  baseRefName: string;
  author: { login: string };
}

const HEAD_POLLS = 15;
const HEAD_POLL_MS = 2000;
const WATCH_FAILURES = 10;

// A failed gh call (no network, VPN, sign-in) stops the run: read as "no pull request", it would pick a wrong phase.
async function ghOrDie(args: string[]): Promise<string> {
  try {
    return await gh(args);
  } catch (error) {
    return die(`gh ${args.slice(0, 2).join(' ')} failed: ${errText(error)}`);
  }
}

async function viewPr(branch: string): Promise<ViewedPr | undefined> {
  try {
    return JSON.parse(
      await gh(['pr', 'view', branch, '--json', 'url,number,state,headRefOid,baseRefName,author']),
    ) as ViewedPr;
  } catch (error) {
    if (/no pull requests found/iu.test(errText(error))) return undefined;
    return die(`gh pr view failed: ${errText(error)}`);
  }
}

async function pushTime(repo: string, branch: string, head: string): Promise<number | undefined> {
  const out = await gh([
    'api',
    `${repo}/activity?ref=${encodeURIComponent(branch)}&activity_type=push&per_page=100`,
    '--jq',
    `[.[] | select(.after == "${head}") | .timestamp][0] // ""`,
  ]);
  return out === '' ? undefined : Math.floor(Date.parse(out) / 1000);
}

async function fetchPr(ref: PrRef): Promise<{ me: string; pr: PrFacts }> {
  const out = await gh([
    'api',
    'graphql',
    '-f',
    `query=${QUERY}`,
    // -f keeps a name such as 2048 a string.
    '-f',
    `o=${ref.owner}`,
    '-f',
    `r=${ref.repo}`,
    '-F',
    `n=${ref.number}`,
  ]);
  const { repository, viewer } = (
    JSON.parse(out) as { data: { repository: { pullRequest: GqlPr }; viewer: { login: string } } }
  ).data;
  const pr = repository.pullRequest;
  const repo = `repos/${ref.owner}/${ref.repo}`;
  const [runs, pushedAt] = await Promise.all([
    attempt(async () =>
      gh([
        'api',
        `${repo}/actions/runs?head_sha=${pr.headRefOid}&per_page=100`,
        '--jq',
        '[.workflow_runs[] | {name, status}]',
      ]),
    ),
    attempt(async () => pushTime(repo, pr.headRefName, pr.headRefOid)),
  ]);
  return {
    me: viewer.login,
    pr: toPrFacts(pr, viewer.login, { pushedAt, runs: JSON.parse(runs ?? '[]') as WorkflowRun[] }),
  };
}

interface RecordRef {
  owner: string;
  repo: string;
  name: string;
}

function recordPath(ref: RecordRef): string {
  const cache = process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache');
  return path.join(cache, 'sship', ref.owner, ref.repo, `${ref.name}.json`);
}

async function readRecord(refs: RecordRef[]): Promise<ReviewRecord> {
  const texts = await Promise.all(refs.map(async (ref) => attempt(async () => readFile(recordPath(ref), 'utf8'))));
  const text = texts.find((candidate) => candidate !== undefined);
  return text === undefined ? NO_REVIEWS : parseReviewRecord(JSON.parse(text));
}

async function recordRefs(ref: PrRef | undefined, branch: string, onBase: boolean): Promise<RecordRef[]> {
  const refs: RecordRef[] = [];
  if (ref) refs.push({ name: String(ref.number), owner: ref.owner, repo: ref.repo });
  if (!onBase) {
    const nameWithOwner = ref
      ? `${ref.owner}/${ref.repo}`
      : await ghOrDie(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);
    const [owner = '', repo = ''] = nameWithOwner.split('/');
    refs.push({ name: `branch-${encodeURIComponent(branch)}`, owner, repo });
  }
  return refs;
}

async function diffId(base: string): Promise<string> {
  const diff = await git(['diff', `origin/${base}...HEAD`], { raw: true });
  if (diff === '') return '';
  const patchId = await gitWithInput(['patch-id', '--stable'], diff);
  return patchId.split(' ')[0] ?? '';
}

async function resolveBase(baseArg: string | undefined, viewed: ViewedPr | undefined): Promise<string> {
  if (baseArg !== undefined && isPrRef(baseArg))
    die(`${baseArg} is a pull request, not a base branch: check out its branch, then run without it`);
  const originHead = await attempt(async () => git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']));
  const base = pickBase(baseArg, viewed?.baseRefName, originHead);
  if (base === undefined) die('no base branch: name one, or set origin/HEAD (git remote set-head origin -a)');
  return base;
}

async function remoteCounts(branch: string): Promise<[number, number | null]> {
  const remote = await attempt(async () => git(['rev-list', '--left-right', '--count', `origin/${branch}...HEAD`]));
  if (remote === undefined) return [0, null];
  const [behind = 0, ahead = 0] = remote.split(/\s+/u).map(Number);
  return [behind, ahead];
}

// One fetch for both refs. A branch not yet on the remote fails it, so the base is then fetched alone.
async function fetchRefs(base: string, branch: string | undefined): Promise<void> {
  const both =
    branch === undefined ? undefined : await attempt(async () => git(['fetch', '--quiet', 'origin', base, branch]));
  if (both !== undefined) return;
  try {
    await git(['fetch', '--quiet', 'origin', base]);
  } catch (error) {
    die(`git fetch origin ${base} failed: ${errText(error)}`);
  }
}

async function localFacts(base: string, branch: string) {
  const [status, fromBase, [behindRemote, aheadOfRemote], id] = await Promise.all([
    git(['status', '--porcelain=v1', '-z', '-uall'], { raw: true }),
    attempt(async () => git(['rev-list', '--left-right', '--count', `origin/${base}...HEAD`])),
    remoteCounts(branch),
    diffId(base),
  ]);
  const changes = parseStatus(status);
  const [behindBase = 1, ahead = 0] = fromBase?.split(/\s+/u).map(Number) ?? [];
  return {
    ahead,
    aheadOfRemote,
    baseMerged: behindBase === 0,
    behindRemote,
    changes,
    diffId: id,
    unheld: changes.filter((change) => change.hold === undefined).length,
  };
}

async function gather(baseArg: string | undefined, loop: LoopOptions = {}) {
  const [root, branch] = await Promise.all([git(['rev-parse', '--show-toplevel']), git(['branch', '--show-current'])]);
  const viewed = branch === '' ? undefined : await viewPr(branch);
  const base = await resolveBase(baseArg, viewed);
  const onBase = branch === '' || branch === base;

  const ref = viewed ? parsePrUrl(viewed.url) : undefined;

  const [, fetched, records] = await Promise.all([
    fetchRefs(base, onBase ? undefined : branch),
    ref ? fetchPr(ref) : { me: '', pr: null },
    recordRefs(ref, branch, onBase),
  ]);

  const { changes, ...local } = await localFacts(base, branch);
  const facts: Facts = {
    ...local,
    detached: branch === '',
    mine: viewed !== undefined && viewed.author.login === fetched.me,
    now: Math.floor(Date.now() / 1000),
    onBase,
    pr: fetched.pr,
    review: await readRecord(records),
    ...loop,
  };
  return { base, branch, changes, facts, record: records[0], ref, root, viewed };
}

type Gathered = Awaited<ReturnType<typeof gather>>;

function prSummary(gathered: Gathered, pr: PrFacts | null) {
  if (!gathered.viewed || !pr) return null;
  const { deadline, failing, pending, state, unanswered, unresolved } = pr;
  return {
    deadline,
    failing,
    mine: gathered.facts.mine,
    number: gathered.viewed.number,
    pending,
    state,
    unanswered,
    unresolved,
    url: gathered.viewed.url,
  };
}

function report(gathered: Gathered, facts = gathered.facts): number {
  const decision = decide(facts);
  const output = {
    ...decision,
    ahead: facts.ahead,
    base: gathered.base,
    branch: gathered.branch,
    changes: gathered.changes,
    diffId: facts.diffId,
    instructions: instructionsPath(decision.phase),
    pr: prSummary(gathered, facts.pr),
    reviewRounds: facts.review.rounds,
    template: TEMPLATES.find((template) => existsSync(path.join(gathered.root, template))) ?? null,
  };
  console.log(JSON.stringify(output, null, 2));
  return decision.exit;
}

type LoopOptions = Pick<Facts, 'skipReview' | 'maxRounds' | 'skipQa'>;

function wholeNumber(value: string | undefined, option: string): number | undefined {
  const n = value === undefined ? undefined : Number(value);
  if (n !== undefined && (!Number.isInteger(n) || n < 1)) die(`${option} takes a whole number of at least 1`);
  return n;
}

function loopArgs(args: string[]): { positionals: string[]; loop: LoopOptions } {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    args,
    options: {
      'review-rounds': { type: 'string' },
      'skip-local-review': { type: 'boolean' },
      'skip-qa': { type: 'boolean' },
    },
  });
  return {
    loop: {
      maxRounds: wholeNumber(values['review-rounds'], '--review-rounds'),
      skipQa: values['skip-qa'] ?? false,
      skipReview: values['skip-local-review'] ?? false,
    },
    positionals,
  };
}

async function next(args: string[]): Promise<void> {
  const { positionals, loop } = loopArgs(args);
  process.exit(report(await gather(positionals[0], loop)));
}

interface PrContent {
  // As gh arguments: --attach <file#alt> for each.
  attach: string[];
  bodyFile?: string;
  title?: string;
}

function prContent(values: { attach?: string[]; 'body-file'?: string; title?: string }): PrContent {
  const attach = values.attach ?? [];
  const missing = attach.map((attachment) => attachment.split('#')[0] ?? '').filter((file) => !existsSync(file));
  if (missing.length > 0) die(`--attach: no file at ${missing.join(', ')}`);
  const bodyFile = values['body-file'];
  if (bodyFile !== undefined) {
    const body = existsSync(bodyFile) ? readFileSync(bodyFile, 'utf8') : '';
    if (body.trim() === '') die(`--body-file: ${bodyFile} is missing or empty`);
    const files = attach.map((attachment) => path.resolve(attachment.split('#')[0] ?? ''));
    const unplaced = unplacedAttachments(body, [path.dirname(path.resolve(bodyFile)), process.cwd()], files);
    if (unplaced.length > 0) {
      die(
        `--attach: ${unplaced.join(', ')} not referenced in ${bodyFile}, so gh would append it to the end; reference each by its path relative to the body file's folder, as ![alt](./name.png)`,
      );
    }
    // gh prints hints on stderr; a body read back with stderr merged carries them into the PR.
    if (/^hint: |gh event listen/mu.test(body)) {
      die(`--body-file: ${bodyFile} holds gh CLI hint text; read the body with stderr discarded and write it again`);
    }
  }
  return { attach: attach.flatMap((attachment) => ['--attach', attachment]), bodyFile, title: values.title };
}

async function createPr(base: string, branch: string, { attach, bodyFile, title }: PrContent): Promise<void> {
  if (!title || !bodyFile) die('no open PR: give --title and --body-file');
  try {
    await gh(['pr', 'create', '--base', base, '--head', branch, '--title', title, '--body-file', bodyFile, ...attach]);
  } catch (error) {
    die(`gh pr create failed: ${errText(error)}`);
  }
}

async function editPr(branch: string, { attach, bodyFile, title }: PrContent): Promise<void> {
  const args = [...(title ? ['--title', title] : []), ...(bodyFile ? ['--body-file', bodyFile] : []), ...attach];
  if (args.length === 0) return;
  try {
    await gh(['pr', 'edit', branch, ...args]);
  } catch (error) {
    die(`gh pr edit failed: ${errText(error)}`);
  }
}

async function waitForHead(branch: string): Promise<string> {
  const head = await git(['rev-parse', 'HEAD']);
  for (let i = 0; i < HEAD_POLLS; i += 1) {
    // eslint-disable-next-line no-await-in-loop -- polls until GitHub shows the pushed head
    const pr = await viewPr(branch);
    if (pr?.state === 'OPEN' && pr.headRefOid === head) return pr.url;
    // eslint-disable-next-line no-await-in-loop -- polls until GitHub shows the pushed head
    await sleep(HEAD_POLL_MS);
  }
  return die(`GitHub does not show the PR at ${head} after ${(HEAD_POLLS * HEAD_POLL_MS) / 1000} seconds`);
}

async function writeRecord(ref: RecordRef, record: ReviewRecord): Promise<void> {
  const file = recordPath(ref);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(record, null, 2)}\n`);
}

// On the user's own pull request a push comes before each review, so a reset there would never let the rounds run out.
async function resetRounds(ref: RecordRef, record: ReviewRecord, existing: ViewedPr | undefined): Promise<void> {
  if (record.rounds === 0) return;
  const author = existing?.state === 'OPEN' ? existing.author.login : undefined;
  if (author !== undefined && author === (await ghOrDie(['api', 'user', '--jq', '.login']))) return;
  await writeRecord(ref, { ...record, rounds: 0 });
}

async function publish(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    args,
    options: {
      attach: { multiple: true, type: 'string' },
      'body-file': { type: 'string' },
      title: { type: 'string' },
    },
  });
  const base = positionals[0]?.replace(/^origin\//u, '');
  if (!base) die('usage: ship.ts publish <base> [--title <title> --body-file <file> [--attach <file#alt>]...]');
  const content = prContent(values);

  const branch = await git(['branch', '--show-current']);
  if (branch === '' || branch === base) die(`push from a branch other than ${base}`);

  try {
    await git(['push', '--quiet', '-u', 'origin', 'HEAD']);
  } catch (error) {
    die(`push failed: ${errTail(error)}`);
  }

  const existing = await viewPr(branch);
  const created = existing?.state !== 'OPEN';
  await (created ? createPr(base, branch, content) : editPr(branch, content));
  const url = await waitForHead(branch);
  const records = await recordRefs(parsePrUrl(url), branch, false);
  await resetRounds(records[0], await readRecord(records), existing);
  console.log(JSON.stringify({ created, url }));
}

async function recordReview(
  ref: RecordRef,
  record: ReviewRecord,
  result: { clean: boolean; diffId: string; head: string },
): Promise<void> {
  const updated = addReview(record, result);
  await writeRecord(ref, updated);
  console.log(JSON.stringify({ ...result, rounds: updated.rounds }));
}

function reviewResult(clean: boolean | undefined, found: string | undefined, nits: boolean): boolean | undefined {
  if (nits && !clean) die('--nits goes with --clean');
  if (!clean && found === undefined) return undefined;
  const n = Number(found ?? 0);
  if (clean === (found !== undefined) || !Number.isInteger(n) || n < 0) die('give either --clean or --found <number>');
  return clean || n === 0;
}

// The commit a result counts for. --nits: the commits since the clean review fix only its nits, so they need no round
// of their own.
async function reviewedCommit(facts: Facts, nits: boolean): Promise<{ diffId: string; head: string }> {
  const { pending } = facts.review;
  if (!pending) die('no review to record: run ship.ts review, review its range, then record the result');
  if (!nits) return pending;
  if (facts.unheld > 0) die('commit the nit fixes before you record them');
  return { diffId: facts.diffId, head: await git(['rev-parse', 'HEAD']) };
}

async function review(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    args,
    options: { clean: { type: 'boolean' }, found: { type: 'string' }, nits: { type: 'boolean' } },
  });
  const nits = values.nits === true;
  const result = reviewResult(values.clean, values.found, nits);
  const g = await gather(positionals[0]);
  const { facts, record } = g;
  if (facts.detached) die('HEAD is detached: switch back to the branch that holds the work');
  if (!record) die(`no branch to review: ${g.branch} is the base`);
  if (facts.diffId === '') die('the branch has no diff from the base');
  if (result !== undefined) {
    await recordReview(record, facts.review, { clean: result, ...(await reviewedCommit(facts, nits)) });
    return;
  }
  if (facts.unheld > 0) die('commit before you review');
  const { range, since } = await reviewRange(g.base, facts.review.lastReviewedCommit);
  const head = await git(['rev-parse', 'HEAD']);
  await writeRecord(record, { ...facts.review, pending: { diffId: facts.diffId, head } });
  console.log(JSON.stringify({ diffId: facts.diffId, range, rounds: facts.review.rounds, since }));
}

async function qa(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    args,
    options: { again: { type: 'boolean' } },
  });
  const g = await gather(positionals[0]);
  if (!g.facts.pr || !g.viewed || !g.record) die('no open pull request to QA: run next');
  const head = await git(['rev-parse', 'HEAD']);
  await writeRecord(g.record, { ...g.facts.review, qa: values.again ? null : head });
  console.log(JSON.stringify({ head, url: g.viewed.url }));
}

async function pollPr(ref: PrRef, interval: number): Promise<PrFacts> {
  for (let failures = 1; ; failures += 1) {
    // eslint-disable-next-line no-await-in-loop -- polls GitHub at the interval, and retries a failed call after it
    await sleep(interval);
    try {
      // eslint-disable-next-line no-await-in-loop -- polls GitHub at the interval, and retries a failed call after it
      const { pr } = await fetchPr(ref);
      return pr;
    } catch (error) {
      if (failures >= WATCH_FAILURES) die(`gh failed ${WATCH_FAILURES} times in a row: ${errText(error)}`);
    }
  }
}

async function watch(args: string[]): Promise<void> {
  const { positionals, loop } = loopArgs(args);
  const interval = Number(positionals[1] ?? '60') * 1000;
  if (!(interval > 0)) die('usage: ship.ts watch [base] [interval-seconds] [loop options]');
  const g = await gather(positionals[0], loop);
  const { ref } = g;
  // A harness reads a background command's non-zero exit as a failure, so watch exits 0 and the JSON carries the phase.
  if (decide(g.facts).phase !== 'watch' || !ref || !g.facts.pr) {
    report(g);
    return;
  }

  const startHead = g.facts.pr.head;
  for (;;) {
    // eslint-disable-next-line no-await-in-loop -- polls GitHub until the phase is no longer watch
    const pr = await pollPr(ref, interval);
    if (pr.head !== startHead) {
      // eslint-disable-next-line no-await-in-loop -- a new head changes the local facts too, so they are read again
      report(await gather(positionals[0], loop));
      return;
    }
    const facts: Facts = { ...g.facts, now: Math.floor(Date.now() / 1000), pr };
    if (decide(facts).phase !== 'watch') {
      report(g, facts);
      return;
    }
  }
}

interface HeadPr {
  headRefName: string;
  isCrossRepository: boolean;
  state: string;
  url: string;
}

// publish pushes to origin, so only an open PR from a branch of this repository can be shipped.
async function shippablePr(target: string): Promise<HeadPr> {
  const [viewed, here] = await Promise.all([
    ghOrDie(['pr', 'view', target, '--json', 'headRefName,isCrossRepository,state,url']),
    ghOrDie(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']),
  ]);
  const pr = JSON.parse(viewed) as HeadPr;
  const ref = parsePrUrl(pr.url);
  if (pr.state !== 'OPEN') die(`${pr.url} is ${pr.state.toLowerCase()}`);
  if (pr.isCrossRepository) die(`${pr.url} comes from a fork, and publish pushes to origin`);
  if (`${ref?.owner}/${ref?.repo}`.toLowerCase() !== here.toLowerCase()) die(`${pr.url} is not in ${here}`);
  return pr;
}

async function worktree(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, args, options: { path: { type: 'string' } } });
  const [target] = positionals;
  if (!target || !isPrRef(target)) die('usage: ship.ts worktree <PR number or URL> [--path <dir>]');
  const { headRefName: branch, url } = await shippablePr(target);
  const worktrees = parseWorktrees(await git(['worktree', 'list', '--porcelain']));
  const existing = worktrees.find((tree) => tree.branch === branch);
  if (existing) {
    console.log(JSON.stringify({ branch, checkout: existing.path, created: false, url }));
    return;
  }
  const checkout = values.path ?? worktreePath(worktrees[0].path, branch);
  try {
    await git(['fetch', '--quiet', 'origin', branch]);
    await git(['worktree', 'add', '--quiet', checkout, branch]);
  } catch (error) {
    die(`no worktree for ${branch}: ${errText(error)}`);
  }
  console.log(JSON.stringify({ branch, checkout, created: true, url }));
}

const commands: Record<string, (args: string[]) => Promise<void>> = { next, publish, qa, review, watch, worktree };
const [command = '', ...rest] = process.argv.slice(2);
const handler = commands[command];
if (!handler) die(`usage: ship.ts <${Object.keys(commands).join('|')}> ...`);
try {
  await handler(rest);
} catch (error) {
  die(errText(error));
}
