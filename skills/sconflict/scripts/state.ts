#!/usr/bin/env node
// Read where a branch update stands: the branch, its checkout, its base, the git operation in progress,
// each conflicted file with both sides named in branch/other terms, and the markers left in tracked files.
// Usage: state.ts [PR number, url or branch] [base] [--since <old head>] [--history] [--wait-mergeable]

import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import {
  commitsByPath,
  conflictKind,
  errText,
  generatedPaths,
  isLockfile,
  isPrRef,
  isUnmerged,
  parseArgs,
  parseMarkers,
  parseStatus,
  pickBase,
  reviewPlan,
  sideRefs,
  suggestStrategy,
  worktreeOf,
} from './lib.ts';
import type { Operation, StatusEntry } from './lib.ts';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

let cwd = process.cwd();

async function git(args: string[], { raw = false } = {}): Promise<string> {
  const { stdout } = await run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  return raw ? stdout : stdout.trim();
}

async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

async function attempt<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch {
    return undefined;
  }
}

// For a git command whose exit 1 is an answer (no match, not an ancestor) rather than a failure.
async function gitAnswer(args: string[]): Promise<string | undefined> {
  try {
    return await git(args);
  } catch (error) {
    if ((error as { code?: unknown }).code === 1) return undefined;
    throw error;
  }
}

interface Pr {
  number: number;
  url: string;
  state: string;
  headRefName: string;
  baseRefName: string;
  mergeable: string;
}

const MERGEABLE_RETRIES = 10;
const MERGEABLE_WAIT_MS = 3000;

// GitHub answers UNKNOWN, or the CONFLICTING it worked out before the push, for a few seconds after a push.
// A branch that already contains the base's remote tip cannot conflict with it.
async function isUnsettled(pr: Pr): Promise<boolean> {
  if (pr.state !== 'OPEN') return false;
  if (pr.mergeable !== 'CONFLICTING') return pr.mergeable === 'UNKNOWN';
  const contained = await attempt(async () => {
    const listed = await git(['ls-remote', 'origin', `refs/heads/${pr.baseRefName}`]);
    const [tip] = listed.split('\t');
    return git(['merge-base', '--is-ancestor', tip, `refs/heads/${pr.headRefName}`]);
  });
  return contained !== undefined;
}

interface PrRead {
  pr?: Pr;
  error?: string;
}

async function readPr(target: string | undefined, wait: boolean): Promise<PrRead> {
  async function view() {
    return JSON.parse(
      await gh([
        'pr',
        'view',
        ...(target ? [target] : []),
        '--json',
        'number,url,state,headRefName,baseRefName,mergeable',
      ]),
    ) as Pr;
  }
  async function lookUp(): Promise<PrRead> {
    try {
      return { pr: await view() };
    } catch (error) {
      const text = errText(error);
      // gh exits non-zero both when the branch has no PR and when gh itself fails.
      return /no pull requests found/iu.test(text) ? {} : { error: text };
    }
  }
  let read = await lookUp();
  if (wait) {
    // eslint-disable-next-line no-await-in-loop -- polls GitHub until it has computed mergeability
    for (let i = 0; i < MERGEABLE_RETRIES && read.pr && (await isUnsettled(read.pr)); i += 1) {
      // eslint-disable-next-line no-await-in-loop -- gives GitHub time between polls
      await setTimeout(MERGEABLE_WAIT_MS);
      // eslint-disable-next-line no-await-in-loop -- each poll depends on the wait before it
      read = await lookUp();
    }
  }
  return read;
}

async function gitPaths(...names: string[]): Promise<string[]> {
  const args = names.flatMap((name) => ['--git-path', name]);
  const paths = await git(['rev-parse', '--path-format=absolute', ...args]);
  return paths.split('\n');
}

async function operation(): Promise<Operation | undefined> {
  const [merge, apply, mergeHead, pick] = await gitPaths(
    'rebase-merge',
    'rebase-apply',
    'MERGE_HEAD',
    'CHERRY_PICK_HEAD',
  );
  if (existsSync(merge) || existsSync(apply)) return 'rebase';
  if (existsSync(mergeHead)) return 'merge';
  if (existsSync(pick)) return 'cherry-pick';
  return undefined;
}

// What git saved about the branch when a rebase began, by either of its backends.
async function savedByRebase(name: string): Promise<string | undefined> {
  const files = await gitPaths(`rebase-merge/${name}`, `rebase-apply/${name}`);
  const file = files.find((candidate) => existsSync(candidate));
  return file && readFileSync(file, 'utf8').trim();
}

// During a rebase HEAD is the base plus the commits replayed so far, so the branch's own head is orig-head.
async function branchHead(): Promise<string> {
  return (await savedByRebase('orig-head')) ?? git(['rev-parse', 'HEAD']);
}

async function currentBranch(): Promise<string | undefined> {
  const name = await git(['branch', '--show-current']);
  if (name) return name;
  const saved = await savedByRebase('head-name');
  return saved?.replace(/^refs\/heads\//u, '');
}

async function conflicts(inProgress: Operation, tracked: StatusEntry[]) {
  const refs = sideRefs(inProgress);
  // A cherry-pick brings in one commit, not the ones before it on its branch.
  const mergeBase = await attempt(async () =>
    inProgress === 'cherry-pick'
      ? git(['rev-parse', '--verify', `${refs.other}^`])
      : git(['merge-base', refs.branch, refs.other]),
  );
  const entries = tracked.filter((entry) => isUnmerged(entry.xy));
  if (entries.length === 0) return { files: [], mergeBase, refs };
  const paths = entries.map((entry) => entry.path);
  // One log per side for every conflicted file. Combined diffs keep a merge that changed a file on both
  // sides, which a plain --name-only would list with no files.
  async function log(ref: string) {
    if (!mergeBase) return new Map<string, string[]>();
    const args = ['log', '--no-renames', '--diff-merges=combined', '--format=%x00%h %s', '--name-only'];
    return commitsByPath(await git(['-c', 'core.quotePath=false', ...args, `${mergeBase}..${ref}`, '--', ...paths]));
  }
  const [attrs, branchLog, otherLog] = await Promise.all([
    git(['check-attr', '-z', 'linguist-generated', '--', ...paths]),
    log(refs.branch),
    log(refs.other),
  ]);
  const generated = generatedPaths(attrs);
  return {
    files: entries.map((entry) => ({
      branchCommits: branchLog.get(entry.path) ?? [],
      generated: isLockfile(entry.path) || generated.has(entry.path),
      kind: conflictKind(entry.xy, inProgress),
      otherCommits: otherLog.get(entry.path) ?? [],
      path: entry.path,
    })),
    mergeBase,
    refs,
  };
}

// filteredCount, not totalCount: totalCount counts every timeline item whatever the filter.
const FORCE_PUSHES = `query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$number){
  timelineItems(itemTypes:[HEAD_REF_FORCE_PUSHED_EVENT]){filteredCount}}}}`;

async function forcePushes(pr: Pr): Promise<number | undefined> {
  const [owner = '', repo = ''] = new URL(pr.url).pathname.split('/').slice(1, 3);
  const count = await attempt(async () =>
    gh([
      'api',
      'graphql',
      '-f',
      `owner=${owner}`,
      '-f',
      `repo=${repo}`,
      '-F',
      `number=${pr.number}`,
      '-f',
      `query=${FORCE_PUSHES}`,
      '--jq',
      '.data.repository.pullRequest.timelineItems.filteredCount',
    ]),
  );
  return count === undefined ? undefined : Number(count);
}

type Base = ReturnType<typeof pickBase>;

async function history(wanted: boolean, baseTask: Promise<Base>, prTask: Promise<PrRead>) {
  if (!wanted) return null;
  const [{ base }, { pr }] = await Promise.all([baseTask, prTask]);
  const [merges, pushes] = await Promise.all([
    base ? attempt(async () => git(['rev-list', '--merges', '--count', `origin/${base}..HEAD`])) : undefined,
    pr ? forcePushes(pr) : undefined,
  ]);
  const mergesFromBase = Number(merges ?? 0);
  return { forcePushes: pushes ?? null, mergesFromBase, suggested: suggestStrategy(mergesFromBase, pushes) };
}

async function review(since: string | undefined) {
  if (since === undefined) return null;
  const isAncestor = (await gitAnswer(['merge-base', '--is-ancestor', since, 'HEAD'])) !== undefined;
  const merges = isAncestor ? await git(['rev-list', '--merges', '--first-parent', `${since}..HEAD`]) : '';
  const oldest = merges.split('\n').findLast(Boolean);
  return reviewPlan(since, isAncestor, oldest && (await git(['rev-parse', '--short', oldest])));
}

// Past this many paths, one pathspec per file risks the argument limit, so the whole tree is searched.
const MAX_MARKER_PATHS = 1000;

// The files that differ from the base: a marker this update left can only be in one of them, and a line the
// base already has, such as a markdown heading underlined with =======, is not one.
async function changedFiles(base: string | undefined): Promise<string[] | undefined> {
  if (!base) return undefined;
  // -z, because git otherwise quotes a name such as café.md, and the quoted name matches no file.
  const args = ['diff', '--name-only', '--diff-filter=d', '-z'];
  const fromOrigin = await attempt(async () => git([...args, `origin/${base}`], { raw: true }));
  const out = fromOrigin ?? (await attempt(async () => git([...args, base], { raw: true })));
  return out?.split('\0').filter(Boolean);
}

async function markers(baseTask: Promise<Base>): Promise<string[]> {
  const { base } = await baseTask;
  const files = await changedFiles(base);
  if (files?.length === 0) return [];
  const paths = files && files.length <= MAX_MARKER_PATHS ? ['--', ...files] : [];
  const grep = ['-c', 'core.quotePath=false', 'grep', '-I', '-nE', '^(<<<<<<<|=======|>>>>>>>)( |$)'];
  return parseMarkers((await gitAnswer([...grep, ...paths])) ?? '');
}

// Unmerged files are in the index, so skipping the scan for untracked ones loses no conflict.
async function status(): Promise<StatusEntry[]> {
  // raw: the first entry can start with a space, which is half of its status.
  return parseStatus(await git(['status', '--porcelain=v1', '-z', '--untracked-files=no'], { raw: true }));
}

// A base given as an argument needs no PR, so nothing waits on gh for it.
async function baseOf(arg: string | undefined, prTask: Promise<PrRead>, originHead?: string): Promise<Base> {
  const read = arg ? undefined : await prTask;
  return pickBase(arg, read?.pr?.baseRefName, originHead);
}

const USAGE = 'Usage: state.ts [PR number, url or branch] [base] [--since <old head>] [--history] [--wait-mergeable]';

try {
  if (process.argv.includes('-h') || process.argv.includes('--help')) {
    console.log(USAGE);
    process.exit(0);
  }
  const args = parseArgs(process.argv.slice(2));

  const [here, worktrees, top, originHead] = await Promise.all([
    currentBranch(),
    git(['worktree', 'list', '--porcelain']),
    git(['rev-parse', '--show-toplevel']),
    attempt(async () => git(['symbolic-ref', 'refs/remotes/origin/HEAD'])),
  ]);
  // eslint-disable-next-line unicorn/prefer-top-level-await -- held, not awaited, so the local reads run while gh answers
  const prTask = readPr(args.target ?? here, Boolean(args.waitMergeable));
  const byPr = args.target !== undefined && isPrRef(args.target);
  const { pr: targetPr } = byPr ? await prTask : {};
  const branch = byPr ? (targetPr?.headRefName ?? here) : (args.target ?? here);
  if (!branch) throw new Error('no branch: pass a PR or a branch, or check one out');

  const checkout = worktreeOf(worktrees, branch) ?? (here === branch ? top : undefined);
  if (checkout) cwd = checkout;
  // eslint-disable-next-line unicorn/prefer-top-level-await -- held so only the reads that need the base wait on gh
  const baseTask = baseOf(args.base, prTask, originHead);

  const [op, found, changes, head, hist, plan] = checkout
    ? await Promise.all([
        operation(),
        markers(baseTask),
        status(),
        branchHead(),
        history(Boolean(args.history), baseTask, prTask),
        review(args.since),
      ])
    : [];
  const [{ pr, error: prError }, { base, from }] = await Promise.all([prTask, baseTask]);
  const state = op && changes ? await conflicts(op, changes) : undefined;

  console.log(
    JSON.stringify(
      {
        base,
        baseFrom: from,
        branch,
        checkout: checkout ?? null,
        conflicts: state?.files ?? [],
        dirty: op ? [] : (changes ?? []).map((entry) => `${entry.xy} ${entry.path}`),
        done: (state?.files.length ?? 0) === 0 && (found ?? []).length === 0,
        head: head ?? null,
        history: hist ?? null,
        markers: found ?? [],
        mergeBase: state?.mergeBase ?? null,
        operation: op ?? null,
        pr: pr ? { mergeable: pr.mergeable, number: pr.number, state: pr.state, url: pr.url } : null,
        prError: prError ?? null,
        review: op ? null : (plan ?? null),
        sides: state?.refs ?? null,
      },
      undefined,
      2,
    ),
  );
} catch (error) {
  console.error(`state.ts: ${errText(error)}`);
  process.exit(1);
}
