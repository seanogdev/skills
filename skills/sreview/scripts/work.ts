#!/usr/bin/env node
// Collect a body of work: the committed diff against the base, and for the current branch its uncommitted diff
// and untracked files. For a PR, its diff and head.
// Usage: work.ts <dir> [PR | branch] [--base <ref>] [-- <path>...]   (writes the diffs into dir and prints JSON)

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { allMine, baseCandidates, die as dieBase, DieError, errText, gh, git, isPrRef, parseWorkArgs } from './lib.ts';
import type { WorkArgs } from './lib.ts';

function die(message: string): never {
  return dieBase('work.ts', message);
}

async function attempt(args: string[]): Promise<string | undefined> {
  try {
    return await git(args);
  } catch {
    return undefined;
  }
}

async function resolves(ref: string): Promise<boolean> {
  return (await attempt(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])) !== undefined;
}

async function firstResolving(refs: string[]): Promise<string | undefined> {
  const found = await Promise.all(refs.map(async (ref) => resolves(ref)));
  return refs[found.indexOf(true)];
}

interface Viewed {
  baseRefName: string;
  baseRefOid: string;
  headRefName: string;
  headRefOid: string;
  number: number;
  url: string;
}

// GitHub refuses the diff of a PR with more than 300 files, so git makes that one.
async function prDiff(target: string, { baseRefOid, headRefOid }: Viewed): Promise<string> {
  try {
    return `${await gh(['pr', 'diff', target])}\n`;
  } catch (error) {
    try {
      await git(['fetch', '--quiet', 'origin', baseRefOid, headRefOid]);
      return await git(['diff', `${baseRefOid}...${headRefOid}`], { raw: true });
    } catch (gitError) {
      return die(`no diff for '${target}': ${errText(error)}; from git: ${errText(gitError)}`);
    }
  }
}

async function prWork({ base, dir, paths, target }: WorkArgs & { target: string }) {
  if (paths.length > 0 || base !== undefined) die('a path or --base works with a branch, not a PR');
  let viewed: Viewed;
  try {
    viewed = JSON.parse(
      await gh(['pr', 'view', target, '--json', 'baseRefName,baseRefOid,headRefName,headRefOid,number,url']),
    ) as Viewed;
  } catch (error) {
    die(`no PR for '${target}': ${errText(error)}`);
  }
  const committed = path.join(dir, 'committed.diff');
  writeFileSync(committed, await prDiff(target, viewed));
  const [owner, repo] = new URL(viewed.url).pathname.split('/').slice(1, 3);
  return {
    base: viewed.baseRefName,
    branch: viewed.headRefName,
    committed,
    headOid: viewed.headRefOid,
    kind: 'pr',
    number: viewed.number,
    repo: `${owner}/${repo}`,
    uncommitted: null,
    untracked: [],
    url: viewed.url,
  };
}

// The base and the range to diff. Without a base branch, the last commit stands in for the work.
async function baseOf(head: string, candidates: string[]) {
  const found = await firstResolving(candidates);
  if (found) return { base: found, log: `${found}..${head}`, range: `${found}...${head}` };
  const parent = `${head}~1`;
  return (await resolves(parent))
    ? { base: parent, log: `${parent}..${head}`, range: `${parent}..${head}` }
    : undefined;
}

async function uncommittedWork(dir: string, pathspec: string[]) {
  const [diff, untracked] = await Promise.all([
    git(['diff', 'HEAD', ...pathspec], { raw: true }),
    // Without a path, ls-files lists only what is under the current folder.
    git(['ls-files', '--others', '--exclude-standard', '-z', ...(pathspec.length > 0 ? pathspec : ['--', ':/'])], {
      raw: true,
    }),
  ]);
  const uncommitted = path.join(dir, 'uncommitted.diff');
  writeFileSync(uncommitted, diff);
  return { uncommitted, untracked: untracked.split('\0').filter(Boolean) };
}

type Span = Awaited<ReturnType<typeof baseOf>>;

async function committedWork(dir: string, span: Span, pathspec: string[]) {
  const committed = path.join(dir, 'committed.diff');
  if (!span) {
    writeFileSync(committed, '');
    return { base: null, commits: [], committed, mine: true, range: null };
  }
  const [diff, log, me] = await Promise.all([
    git(['diff', span.range, ...pathspec], { raw: true }),
    git(['log', '--format=%h%x09%ae%x09%s', span.log, ...pathspec]),
    attempt(['config', 'user.email']),
  ]);
  writeFileSync(committed, diff);
  const commits = log
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'));
  return {
    base: span.base,
    commits: commits.map(([sha, , subject]) => `${sha} ${subject}`),
    committed,
    mine: allMine(
      commits.map(([, email]) => email),
      me,
    ),
    range: span.range,
  };
}

async function checkRefs(head: string, base: string | undefined): Promise<void> {
  if (!(await resolves(head))) die(`no branch or commit '${head}'`);
  if (base !== undefined && !(await resolves(base))) die(`no branch or commit '${base}' for --base`);
}

async function branchWork({ base, dir, paths, target }: WorkArgs) {
  const [current, originHead] = await Promise.all([
    git(['branch', '--show-current']),
    attempt(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']),
  ]);
  const head = target ?? 'HEAD';
  await checkRefs(head, base);
  const pathspec = paths.length > 0 ? ['--', ...paths] : [];
  const here = target === undefined || target === current;
  const span = await baseOf(head, base === undefined ? baseCandidates(target ?? current, originHead) : [base]);
  const [committed, local] = await Promise.all([
    committedWork(dir, span, pathspec),
    here ? uncommittedWork(dir, pathspec) : { uncommitted: null, untracked: [] },
  ]);
  return { branch: target ?? (current || null), kind: 'branch', ...committed, ...local };
}

try {
  let args: WorkArgs;
  try {
    args = parseWorkArgs(process.argv.slice(2));
  } catch (error) {
    die(errText(error));
  }
  mkdirSync(args.dir, { recursive: true });
  const { target } = args;
  const out = target !== undefined && isPrRef(target) ? await prWork({ ...args, target }) : await branchWork(args);
  console.log(JSON.stringify(out, undefined, 2));
} catch (error) {
  if (!(error instanceof DieError)) throw error;
  console.error(error.message);
  process.exit(2);
}
