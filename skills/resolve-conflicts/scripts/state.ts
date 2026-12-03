#!/usr/bin/env node
// Read where a branch update stands: the branch, its checkout, its base, the git operation in progress,
// each conflicted file with both sides named in branch/other terms, and the markers left in tracked files.
// Usage: state.ts [PR number, url or branch] [base] [--since <old head>]

import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import {
  conflictKind,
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
} from './lib.ts';
import type { Operation } from './lib.ts';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

let cwd = process.cwd();

async function git(args: string[]): Promise<string> {
  const { stdout } = await run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

async function attempt<T>(f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch {
    return undefined;
  }
}

interface Pr {
  number: number;
  url: string;
  headRefName: string;
  baseRefName: string;
  mergeable: string;
}

async function readPr(target?: string): Promise<Pr | undefined> {
  const view = async () =>
    JSON.parse(
      await gh(['pr', 'view', ...(target ? [target] : []), '--json', 'number,url,headRefName,baseRefName,mergeable']),
    ) as Pr;
  let pr = await attempt(view);
  for (let i = 0; i < 10 && pr?.mergeable === 'UNKNOWN'; i++) {
    await setTimeout(3000);
    pr = await attempt(view);
  }
  return pr;
}

async function gitPath(name: string): Promise<string> {
  return git(['rev-parse', '--path-format=absolute', '--git-path', name]);
}

async function operation(): Promise<Operation | undefined> {
  if (existsSync(await gitPath('rebase-merge')) || existsSync(await gitPath('rebase-apply'))) return 'rebase';
  if (existsSync(await gitPath('MERGE_HEAD'))) return 'merge';
  if (existsSync(await gitPath('CHERRY_PICK_HEAD'))) return 'cherry-pick';
  return undefined;
}

async function currentBranch(): Promise<string | undefined> {
  const name = await git(['branch', '--show-current']);
  if (name) return name;
  for (const dir of ['rebase-merge', 'rebase-apply']) {
    const head = await gitPath(`${dir}/head-name`);
    if (existsSync(head))
      return readFileSync(head, 'utf8')
        .trim()
        .replace(/^refs\/heads\//u, '');
  }
  return undefined;
}

async function worktreeOf(branch: string): Promise<string | undefined> {
  const list = await git(['worktree', 'list', '--porcelain']);
  for (const block of list.split('\n\n')) {
    const lines = block.split('\n');
    if (lines.includes(`branch refs/heads/${branch}`)) return lines[0].replace(/^worktree /u, '');
  }
  return undefined;
}

async function conflicts(op: Operation) {
  const refs = sideRefs(op);
  const mergeBase = await attempt(async () => git(['merge-base', refs.branch, refs.other]));
  const entries = parseStatus(await git(['status', '--porcelain=v1', '-z'])).filter((e) => isUnmerged(e.xy));
  const log = async (ref: string, path: string) =>
    mergeBase ? (await git(['log', '--oneline', `${mergeBase}..${ref}`, '--', path])).split('\n').filter(Boolean) : [];
  const files = await Promise.all(
    entries.map(async (e) => {
      const attr = await git(['check-attr', 'linguist-generated', '--', e.path]);
      return {
        branchCommits: await log(refs.branch, e.path),
        generated: isLockfile(e.path) || attr.endsWith(': set') || attr.endsWith(': true'),
        kind: conflictKind(e.xy, op),
        otherCommits: await log(refs.other, e.path),
        path: e.path,
      };
    }),
  );
  return { files, mergeBase, refs };
}

async function forcePushes(pr: Pr): Promise<number | undefined> {
  const counts = await attempt(async () =>
    gh([
      'api',
      '--paginate',
      `repos/{owner}/{repo}/issues/${pr.number}/timeline`,
      '--jq',
      '[.[] | select(.event == "head_ref_force_pushed")] | length',
    ]),
  );
  return counts === undefined ? undefined : counts.split('\n').reduce((n, c) => n + Number(c || 0), 0);
}

async function review(since: string) {
  const isAncestor = (await attempt(async () => git(['merge-base', '--is-ancestor', since, 'HEAD']))) !== undefined;
  const merges = isAncestor
    ? (await git(['rev-list', '--merges', '--first-parent', `${since}..HEAD`])).split('\n')
    : [];
  const oldest = merges.filter(Boolean).at(-1);
  return reviewPlan(since, isAncestor, oldest && (await git(['rev-parse', '--short', oldest])));
}

try {
  const args = parseArgs(process.argv.slice(2).filter((a) => a !== '-h' && a !== '--help'));
  if (process.argv.includes('-h') || process.argv.includes('--help')) {
    console.log('Usage: state.ts [PR number, url or branch] [base] [--since <old head>]');
    process.exit(0);
  }

  const here = await currentBranch();
  const pr = await readPr(args.target ?? here);
  const branch = args.target && !isPrRef(args.target) ? args.target : (pr?.headRefName ?? here);
  if (!branch) throw new Error('no branch: pass a PR or a branch, or check one out');

  const worktree = await worktreeOf(branch);
  const top = await git(['rev-parse', '--show-toplevel']);
  const checkout = worktree ?? (here === branch ? top : undefined);
  if (checkout) cwd = checkout;

  const originHead = await attempt(async () => git(['symbolic-ref', 'refs/remotes/origin/HEAD']));
  const { base, from } = pickBase(args.base, pr?.baseRefName, originHead);

  const op = checkout ? await operation() : undefined;
  const state = op ? await conflicts(op) : undefined;
  const markers = checkout
    ? parseMarkers((await attempt(async () => git(['grep', '-nE', '^(<<<<<<<|=======|>>>>>>>)( |$)']))) ?? '')
    : [];
  const dirty =
    checkout && !op
      ? parseStatus(await git(['status', '--porcelain=v1', '-z', '--untracked-files=no'])).map(
          (e) => `${e.xy} ${e.path}`,
        )
      : [];
  const mergesFromBase =
    checkout && base
      ? Number((await attempt(async () => git(['rev-list', '--merges', '--count', `origin/${base}..HEAD`]))) ?? 0)
      : 0;
  const pushes = pr ? await forcePushes(pr) : undefined;

  console.log(
    JSON.stringify(
      {
        base,
        baseFrom: from,
        branch,
        checkout: checkout ?? null,
        conflicts: state?.files ?? [],
        dirty,
        done: (state?.files.length ?? 0) === 0 && markers.length === 0,
        head: checkout ? await git(['rev-parse', 'HEAD']) : null,
        history: { forcePushes: pushes ?? null, mergesFromBase, suggested: suggestStrategy(mergesFromBase, pushes) },
        markers,
        mergeBase: state?.mergeBase ?? null,
        operation: op ?? null,
        pr: pr ? { mergeable: pr.mergeable, number: pr.number, url: pr.url } : null,
        review: args.since && checkout && !op ? await review(args.since) : null,
        sides: state?.refs ?? null,
      },
      undefined,
      2,
    ),
  );
} catch (error) {
  const e = error as { stderr?: string; message?: string };
  console.error(`state.ts: ${(e.stderr || e.message || String(error)).trim().split('\n')[0]}`);
  process.exit(1);
}
