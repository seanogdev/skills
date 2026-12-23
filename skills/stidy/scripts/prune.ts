#!/usr/bin/env node

import { execFile, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import {
  classify,
  errText,
  isNoPr,
  localName,
  parseWorktrees,
  programsIn,
  readArgs,
  repoFlags,
  terminalPrograms,
} from './lib.ts';
import type { Program, PullRequest, Refs } from './lib.ts';

const USAGE = `prune.ts — remove LOCAL branches and their worktrees that are
fully merged into their PR's base branch, plus branches merged into the
fallback base. In the default scope, the one branch also goes once the remote
has all of its commits, merged or not.

SCOPE: the current branch or worktree by default, or the one --branch names; every branch of this
repository with --repo; every repository under each --root (default: your
home folder) with --all.

LOCAL ONLY: this never touches the remote. It removes local worktrees and
deletes local branches. It never pushes, never deletes a remote branch, and
never closes a pull request. GitHub is consulted READ-ONLY (gh pr view) to
learn each branch's base and merge status.

A single branch is cleaned immediately, with no dry-run. --repo and --all
print a plan and change nothing until you pass --apply.

Usage:
  prune.ts                 # clean the current branch or worktree
  prune.ts --branch <name> # clean one branch and its worktree
  prune.ts --repo          # dry-run for every branch of this repository
  prune.ts --all           # dry-run for every repository under each --root
  prune.ts --root <dir>    # where --all looks (repeatable; default: ~)
  prune.ts --apply         # carry out a --repo or --all plan
  prune.ts --base <ref>    # override fallback base (default: origin/<default>)
  prune.ts --force-dirty   # also remove worktrees with uncommitted changes
  prune.ts --no-gh         # ignore GitHub; use the git checks only
  prune.ts --help

A branch counts as MERGED when EITHER:
  1. GitHub reports its pull request as MERGED (via gh). This is keyed on the
     PR's own base branch, so a branch merged into another
     feature branch in a stack is detected, and squash/rebase merges count
     too (their commits are not ancestors, so git alone can't see them); OR
  2. its tip is an ancestor of the fallback base (origin/<default>) — every
     commit on the branch is already in the base. This matches merge-commit
     and fast-forward merges and works with no network access.

GitHub detection needs gh installed and authenticated; without it (or with
--no-gh) only the git checks run: check 2, and PUSHED below in the default
scope. A squash-merged branch that neither covers is kept for manual review.

A branch counts as PUSHED, in the default scope only, when its tip is an
ancestor of origin/<branch> (or its upstream on a remote). The remote then keeps all of
its work, so the local copy can go. --repo and --all keep pushed branches,
since they would also take the worktrees of other open work.

A worktree, or the main checkout on the branch being deleted, with
uncommitted changes is skipped unless --force-dirty. Ignored files
(node_modules, build caches) never block removal.

A worktree that another program in a terminal works in, such as an agent session
or a dev server, is always kept. This check needs lsof.`;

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

// A failed status says nothing about the work in the folder, so it counts as uncommitted changes.
function isDirty(dir: string): boolean {
  const status = git('-C', dir, 'status', '--porcelain');
  return existsSync(dir) && (!status.ok || status.out !== '');
}

let terminal: Program[] | undefined;

// Read once, and only when a worktree is about to go.
function busyWith(worktree: string): Program[] {
  if (terminal === undefined) {
    // lsof exits 1 when it can't read some processes, and still lists the rest.
    const cwds = run('lsof', ['-a', '-d', 'cwd', '-Fpn']).out;
    if (cwds === '')
      console.log('  warn: lsof lists no processes, so a worktree in use by another program is not kept');
    terminal = terminalPrograms(cwds, run('ps', ['-axo', 'pid=,ppid=,tty=,comm=']).out, process.pid);
  }
  return programsIn(worktree, terminal);
}

function gitLive(...args: string[]): boolean {
  return spawnSync('git', args, { stdio: 'inherit' }).status === 0;
}

function printList(heading: string, items: string[]): void {
  if (items.length === 0) return;
  console.log(heading);
  for (const item of items) console.log(`  - ${item}`);
}

const options = readArgs(process.argv.slice(2));
if (typeof options === 'string') {
  console.error(`error: ${options}`);
  process.exit(2);
}
if (options.help) {
  console.log(USAGE);
  process.exit(0);
}
const { forceDirty, scope, useGh } = options;

if (scope === 'all') {
  const { roots } = options;
  const found = run('find', [
    ...(roots.length > 0 ? roots : [homedir()]),
    // The names below prune what is under a root, not a root that has one of them itself.
    '-mindepth',
    '1',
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
      outputs[i].resolve(await captured(repo, [process.argv[1], '--repo', ...repoFlags(options)]));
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
const current = options.named || git('branch', '--show-current').out;
const { root, byBranch: worktrees } = parseWorktrees(git('worktree', 'list', '--porcelain').out);
process.chdir(root);

let { base } = options;
if (!base) {
  const def = git('symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD').out.replace(/^origin\//u, '');
  base = `origin/${def || 'main'}`;
}
const baseName = localName(base, git('remote').out.split('\n'));

const refs: Refs = {
  count: (range) => {
    const count = git('rev-list', '--count', range);
    return count.ok ? count.out : undefined;
  },
  exists: (ref) => git('rev-parse', '--verify', '--quiet', ref).ok,
  isAncestor: (branch, ref) => git('merge-base', '--is-ancestor', branch, ref).ok,
  tip: (branch) => git('rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).out,
  upstream: (branch) => {
    // A branch can track another local one, and commits there are on no remote.
    const upstream = git('rev-parse', '--symbolic-full-name', `${branch}@{upstream}`).out;
    return upstream.startsWith('refs/remotes/') ? upstream.replace('refs/remotes/', '') : undefined;
  },
};

if (scope === 'branch' && options.named && !refs.exists(`refs/heads/${options.named}`)) {
  console.error(`error: no local branch '${options.named}' in ${root}, so there is nothing to clean`);
  process.exit(1);
}

const ghOk = useGh && run('gh', ['auth', 'status']).ok;

console.log(`Repository: ${root}`);
console.log(`Base:       ${base} (fallback)`);
if (ghOk) console.log('GitHub:     gh authenticated — using PR merge status (read-only)');
else if (useGh) console.log('GitHub:     gh unavailable — git checks only (squash merges go unseen)');
else console.log('GitHub:     disabled (--no-gh) — git checks only (squash merges go unseen)');
const { apply } = options;
console.log(
  apply ? 'Mode:       APPLY (local only — no remote changes)' : 'Mode:       dry-run (pass --apply to execute)',
);
console.log();

console.log('Fetching & pruning...');
if (!git('fetch', '--prune', 'origin').ok) console.log('  warn: fetch failed; using cached refs');
if (!refs.exists(base)) {
  console.error(`error: base ref '${base}' not found`);
  process.exit(1);
}

const checkedOut = git('branch', '--show-current').out;

// A failed lookup leaves the branch to the git checks; the failures are counted so the run can say so.
async function pullRequests(names: string[]): Promise<{ found: Map<string, PullRequest>; failed: string[] }> {
  const found = new Map<string, PullRequest>();
  const failed: string[] = [];
  if (!ghOk) return { failed, found };
  await pool(names, PR_LOOKUPS_AT_ONCE, async (name) => {
    try {
      const { stdout } = await runAsync('gh', ['pr', 'view', name, '--json', 'state,baseRefName,number,headRefOid']);
      if (stdout.trim()) found.set(name, JSON.parse(stdout) as PullRequest);
    } catch (error) {
      if (!isNoPr(errText(error))) failed.push(`${name}: ${errText(error)}`);
    }
  });
  return { failed, found };
}

const removeWorktrees: string[] = [];
const deleteBranches: { branch: string; reason: string }[] = [];
const keep: string[] = [];
const review: string[] = [];
const skip: string[] = [];
const busy: string[] = [];
let switchCurrent = false;

if (ghOk) console.log('Querying GitHub for PR merge status (read-only)...');

// Lists the worktree with the reason when it has to stay.
function canRemove(branch: string, worktree: string): boolean {
  if (isDirty(worktree) && !forceDirty) {
    skip.push(`${branch} — worktree has uncommitted changes, or git cannot read it (${worktree})`);
    return false;
  }
  const programs = busyWith(worktree);
  if (programs.length > 0) {
    busy.push(`${branch} — ${programs.map(({ command, pid }) => `${command} (pid ${pid})`).join(', ')} in ${worktree}`);
  }
  return programs.length === 0;
}

function plan(branch: string, pr: PullRequest | undefined): void {
  const { kind, detail } = classify(branch, pr, { base, baseName, refs, scope });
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
    if (!canRemove(branch, worktree)) return;
    removeWorktrees.push(worktree);
  }
  if (branch === checkedOut) {
    if (isDirty(root) && !forceDirty) {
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
if (prs.failed.length > 0) {
  console.log(`  warn: gh pr view failed for ${prs.failed.length} branch(es); git checks alone decide them`);
  for (const failure of prs.failed) console.log(`    ${failure}`);
}
for (const branch of branches) plan(branch, prs.found.get(branch));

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
printList('Kept, since another program works in the worktree:', busy);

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

let stuckOn = '';
if (switchCurrent) {
  const target = refs.exists(`refs/heads/${baseName}`) ? [baseName] : ['-c', baseName, '--track', base];
  // Quiet, because git's "behind by N commits" is out of date once the merge below runs.
  if (!gitLive('switch', '--quiet', ...target)) {
    stuckOn = checkedOut;
    console.log(`FAILED switch to ${baseName}: kept ${checkedOut}, which the main checkout is still on`);
  } else if (git('merge', '--ff-only', base).ok) {
    console.log(`switched to ${baseName}, which has every commit on ${base}`);
  } else {
    console.log(`switched to ${baseName}, but could not fast-forward it to ${base}`);
  }
}

for (const { branch } of deleteBranches.filter((item) => item.branch !== stuckOn)) {
  console.log(gitLive('branch', '-D', branch) ? `deleted branch: ${branch}` : `FAILED branch: ${branch}`);
}
