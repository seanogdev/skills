#!/usr/bin/env node

import { execFile, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const USAGE = `prune.ts — remove LOCAL branches and their worktrees that are
fully merged into their head (the PR base branch), plus branches merged into
the fallback base. The one branch of the default scope also goes once the
remote holds each of its commits, merged or not.

SCOPE: the current branch or worktree by default, or the one --branch names; every branch of this
repository with --repo; every repository under each --root (default: your
home folder) with --all.

LOCAL ONLY: this never touches the remote. It removes local worktrees and
deletes local branches. It never pushes, never deletes a remote branch, and
never closes a pull request. GitHub is consulted READ-ONLY (gh pr view) to
learn each branch's base and merge status.

One branch applies at once. --repo and --all are a dry-run: they print a
plan and change nothing until you pass --apply.

Usage:
  prune.ts                 # clean the current branch or worktree
  prune.ts --branch <name> # clean one branch and its worktree
  prune.ts --repo          # dry-run for every branch of this repository
  prune.ts --all           # dry-run for every repository under each --root
  prune.ts --root <dir>    # where --all looks (repeatable; default: ~)
  prune.ts --apply         # carry out a --repo or --all plan
  prune.ts --base <ref>    # override fallback base (default: origin/<default>)
  prune.ts --force-dirty   # also remove worktrees with uncommitted changes
  prune.ts --no-gh         # ignore GitHub; use the git-ancestor check only
  prune.ts --help

A branch counts as MERGED when EITHER:
  1. GitHub reports its pull request as MERGED (via gh). This is keyed on the
     PR's own base branch ("its head"), so a branch merged into another
     feature branch in a stack is detected, and squash/rebase merges count
     too (their commits are not ancestors, so git alone can't see them); OR
  2. its tip is an ancestor of the fallback base (origin/<default>) — every
     commit on the branch is already in the base. This matches merge-commit
     and fast-forward merges and works with no network access.

GitHub detection needs gh installed and authenticated; without it (or with
--no-gh) only the ancestor check runs, and squash-merged branches are kept
for manual review.

A branch counts as PUSHED, in the default scope only, when its tip is an
ancestor of origin/<branch> (or its upstream). The remote then keeps all of
its work, so the local copy can go. --repo and --all keep pushed branches,
since they would also take the worktrees of other open work.

A worktree, or the main checkout on the branch being deleted, with
uncommitted changes is skipped unless --force-dirty. Ignored files
(node_modules, build caches) never block removal.`;

type Kind = 'MERGED' | 'PUSHED' | 'REVIEW' | 'KEEP';

interface PullRequest {
  state: string;
  baseRefName: string;
  number: number;
  headRefOid: string;
}

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const runAsync = promisify(execFile);

// Each PR lookup is a network round trip, so a few run at once instead of one per branch in turn.
const PR_LOOKUPS_AT_ONCE = 8;
const REPOS_AT_ONCE = 4;

async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      // eslint-disable-next-line no-await-in-loop -- each worker takes one item at a time, so at most `limit` run at once
      await fn(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => worker()));
}

// A repository's run, stdout and stderr in the order they came, so parallel runs print whole.
async function captured(cwd: string, args: string[]): Promise<string> {
  const child = spawn(process.execPath, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => {
    chunks.push(chunk);
  });
  child.stderr.on('data', (chunk: Buffer) => {
    chunks.push(chunk);
  });
  await once(child, 'close');
  return Buffer.concat(chunks).toString();
}

function run(cmd: string, args: string[]): { ok: boolean; out: string } {
  const result = spawnSync(cmd, args, { encoding: 'utf8' });
  return { ok: result.status === 0, out: (result.stdout ?? '').trim() };
}

function git(...args: string[]): { ok: boolean; out: string } {
  return run('git', args);
}

function gitLive(...args: string[]): boolean {
  return spawnSync('git', args, { stdio: 'inherit' }).status === 0;
}

function printList(heading: string, items: string[]): void {
  if (items.length === 0) return;
  console.log(heading);
  for (const item of items) console.log(`  - ${item}`);
}

type Scope = 'branch' | 'repo' | 'all';

let scope: Scope = 'branch';
let named = '';
const roots: string[] = [];
let apply = false;
let forceDirty = false;
let useGh = true;
let baseOverride = '';

const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i];
  if (arg === '--apply') apply = true;
  else if (arg === '--force-dirty') forceDirty = true;
  else if (arg === '--no-gh') useGh = false;
  else if (arg === '--branch') {
    i += 1;
    named = argv[i] ?? '';
  } else if (arg === '--repo') scope = 'repo';
  else if (arg === '--all') scope = 'all';
  else if (arg === '--root') {
    i += 1;
    roots.push(argv[i] ?? '');
  } else if (arg === '--base') {
    i += 1;
    baseOverride = argv[i] ?? '';
  } else if (arg === '-h' || arg === '--help') {
    console.log(USAGE);
    process.exit(0);
  } else {
    console.error(`unknown argument: ${arg}`);
    process.exit(2);
  }
}

if (scope === 'branch') apply = true;

if (scope === 'all') {
  if (baseOverride) {
    console.error('error: --base names one repository; it does not combine with --all');
    process.exit(2);
  }
  const passed = argv.filter((arg) => ['--apply', '--force-dirty', '--no-gh'].includes(arg));
  const found = run('find', [
    ...(roots.length > 0 ? roots : [homedir()]),
    '(',
    '-name',
    'node_modules',
    '-o',
    '-name',
    'Library',
    '-o',
    '-name',
    '.Trash',
    '-o',
    '(',
    '-name',
    '.*',
    '!',
    '-name',
    '.git',
    ')',
    ')',
    '-prune',
    '-o',
    '-name',
    '.git',
    '-type',
    'd',
    '-print',
  ]);
  const repos = found.out
    .split('\n')
    .filter(Boolean)
    .map((gitDir) => path.dirname(gitDir));
  console.log(`Found ${repos.length} repositories.`);
  const outputs = repos.map(() => Promise.withResolvers<string>());
  const runs = pool(
    repos.map((repo, i) => ({ i, repo })),
    REPOS_AT_ONCE,
    async ({ i, repo }) => {
      outputs[i].resolve(await captured(repo, [process.argv[1], '--repo', ...passed]));
    },
  );
  for (const output of outputs) {
    console.log();
    // eslint-disable-next-line no-await-in-loop -- prints each repository in order as soon as its run ends
    process.stdout.write(await output.promise);
  }
  await runs;
  process.exit(0);
}

if (!git('rev-parse', '--is-inside-work-tree').ok) {
  console.error('error: not inside a git repository');
  process.exit(1);
}
const current = named || git('branch', '--show-current').out;
const root = git('worktree', 'list', '--porcelain').out.split('\n')[0].slice('worktree '.length);
process.chdir(root);

let base = baseOverride;
if (!base) {
  const def = git('symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD').out.replace(/^origin\//u, '');
  base = `origin/${def || 'main'}`;
}
const baseName = base.slice(base.lastIndexOf('/') + 1);

const ghOk = useGh && run('gh', ['auth', 'status']).ok;

console.log(`Repository: ${root}`);
console.log(`Base:       ${base} (fallback)`);
if (ghOk) console.log('GitHub:     gh authenticated — using PR merge status (read-only)');
else if (useGh) console.log('GitHub:     gh unavailable — git-ancestor check only (squash-merges kept)');
else console.log('GitHub:     disabled (--no-gh) — git-ancestor check only');
console.log(
  apply ? 'Mode:       APPLY (local only — no remote changes)' : 'Mode:       dry-run (pass --apply to execute)',
);
console.log();

console.log('Fetching & pruning...');
if (!git('fetch', '--prune', 'origin').ok) console.log('  warn: fetch failed; using cached refs');
if (!git('rev-parse', '--verify', '--quiet', base).ok) {
  console.error(`error: base ref '${base}' not found`);
  process.exit(1);
}

const checkedOut = git('branch', '--show-current').out;

const worktrees = new Map<string, string>();
let worktreePath = '';
for (const line of git('worktree', 'list', '--porcelain').out.split('\n')) {
  if (line.startsWith('worktree ')) worktreePath = line.slice('worktree '.length);
  else if (line.startsWith('branch refs/heads/')) worktrees.set(line.slice('branch refs/heads/'.length), worktreePath);
}

interface Verdict {
  detail: string;
  kind: Kind;
}

async function pullRequests(names: string[]): Promise<Map<string, PullRequest>> {
  const found = new Map<string, PullRequest>();
  if (!ghOk) return found;
  await pool(names, PR_LOOKUPS_AT_ONCE, async (name) => {
    try {
      const { stdout } = await runAsync('gh', ['pr', 'view', name, '--json', 'state,baseRefName,number,headRefOid']);
      if (stdout.trim()) found.set(name, JSON.parse(stdout) as PullRequest);
    } catch {
      // No PR for this branch, or gh failed: the git checks decide it.
    }
  });
  return found;
}

function mergedPullRequest(branch: string, pr: PullRequest): Verdict {
  // Only auto-delete when the local tip IS the commit GitHub merged; a
  // mismatch means unpushed local commits that -D would silently drop.
  const localSha = git('rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).out;
  const merged = `PR #${pr.number} merged into ${pr.baseRefName}`;
  if (pr.headRefOid && localSha === pr.headRefOid) return { detail: merged, kind: 'MERGED' };
  return {
    detail: `${merged}, but local tip differs from merged head (unpushed commits?) — delete by hand`,
    kind: 'REVIEW',
  };
}

function aheadOf(branch: string, pr: PullRequest | undefined): Verdict {
  const prBase = pr?.baseRefName;
  const state = pr?.state;
  const ref = prBase && git('rev-parse', '--verify', '--quiet', `origin/${prBase}`).ok ? `origin/${prBase}` : base;
  const count = git('rev-list', '--count', `${ref}..${branch}`);
  const ahead = count.ok ? count.out : '?';
  if (ref === base) return { detail: `${ahead} ahead of ${baseName}${state ? ` (PR ${state})` : ''}`, kind: 'KEEP' };
  return { detail: `${ahead} ahead of ${prBase} (PR base${state ? `, ${state}` : ''})`, kind: 'KEEP' };
}

function remoteRef(branch: string): string | undefined {
  if (git('rev-parse', '--verify', '--quiet', `origin/${branch}`).ok) return `origin/${branch}`;
  const upstream = git('rev-parse', '--abbrev-ref', '--symbolic-full-name', `${branch}@{upstream}`);
  return upstream.ok && upstream.out ? upstream.out : undefined;
}

// The one branch the user named is done here once the remote holds each of its commits, merged or not.
function pushed(branch: string, pr: PullRequest | undefined): Verdict | undefined {
  if (scope !== 'branch') return undefined;
  const ref = remoteRef(branch);
  if (!ref || !git('merge-base', '--is-ancestor', branch, ref).ok) return undefined;
  return { detail: `every commit is on ${ref}${pr ? ` (PR #${pr.number} ${pr.state})` : ''}`, kind: 'PUSHED' };
}

function classify(branch: string, pr: PullRequest | undefined): Verdict {
  if (pr?.state === 'MERGED') return mergedPullRequest(branch, pr);
  if (git('merge-base', '--is-ancestor', branch, base).ok) return { detail: `ancestor of ${base}`, kind: 'MERGED' };
  return pushed(branch, pr) ?? aheadOf(branch, pr);
}

const removeWorktrees: string[] = [];
const deleteBranches: { branch: string; reason: string }[] = [];
const keep: string[] = [];
const review: string[] = [];
const skip: string[] = [];
let switchCurrent = false;

if (ghOk) console.log('Querying GitHub for PR merge status (read-only)...');

function plan(branch: string, pr: PullRequest | undefined): void {
  const { kind, detail } = classify(branch, pr);
  if (kind === 'REVIEW') {
    review.push(`${branch} (${detail})`);
    return;
  }
  if (kind === 'KEEP') {
    keep.push(`${branch} (${detail})`);
    return;
  }
  const worktree = worktrees.get(branch);
  if (worktree && worktree !== root) {
    if (git('-C', worktree, 'status', '--porcelain').out && !forceDirty) {
      skip.push(`${branch} — worktree has uncommitted changes (${worktree})`);
      return;
    }
    removeWorktrees.push(worktree);
  }
  if (branch === checkedOut) {
    if (git('status', '--porcelain').out && !forceDirty) {
      skip.push(`${branch} — main checkout has uncommitted changes (${root})`);
      return;
    }
    switchCurrent = true;
  }
  deleteBranches.push({ branch, reason: detail });
}

const branches = (
  scope === 'repo' ? git('for-each-ref', '--format=%(refname:short)', 'refs/heads/').out.split('\n') : [current]
).filter((branch) => branch && branch !== baseName);
const prs = await pullRequests(branches);
for (const branch of branches) plan(branch, prs.get(branch));

console.log();
console.log('=== Plan ===');
if (removeWorktrees.length > 0) printList('Worktrees to remove:', removeWorktrees);
else console.log('Worktrees to remove: none');
if (deleteBranches.length > 0) {
  printList(
    'Branches to delete (local only):',
    deleteBranches.map(({ branch, reason }) => `${branch}  [${reason}]`),
  );
} else {
  console.log('Branches to delete: none');
}
if (switchCurrent) console.log(`Note: the main checkout is on this branch, so it will switch to '${baseName}' first.`);
printList('Merged on GitHub but local tip differs (review before deleting):', review);
printList('Keeping:', keep);
printList('Skipped (use --force-dirty to include):', skip);

if (deleteBranches.length === 0 && removeWorktrees.length === 0) {
  console.log();
  console.log(
    review.length > 0 ? 'Nothing to auto-clean. See the review list above to delete by hand.' : 'Nothing to clean.',
  );
  process.exit(0);
}

if (!apply) {
  console.log();
  console.log('Dry-run only. Re-run with --apply to execute (local only — no remote changes).');
  process.exit(0);
}

console.log();
console.log('=== Applying (local only) ===');
for (const worktree of removeWorktrees) {
  console.log(
    gitLive('worktree', 'remove', '--force', worktree)
      ? `removed worktree: ${worktree}`
      : `FAILED worktree: ${worktree}`,
  );
}
git('worktree', 'prune');

if (switchCurrent) {
  if (git('rev-parse', '--verify', '--quiet', `refs/heads/${baseName}`).ok) gitLive('switch', baseName);
  else gitLive('switch', '-c', baseName, '--track', base);
  if (!git('merge', '--ff-only', base).ok) console.log(`  note: could not fast-forward ${baseName}`);
}

for (const { branch } of deleteBranches) {
  console.log(gitLive('branch', '-D', branch) ? `deleted branch: ${branch}` : `FAILED branch: ${branch}`);
}

console.log();
console.log('=== Done ===');
gitLive('worktree', 'list');
