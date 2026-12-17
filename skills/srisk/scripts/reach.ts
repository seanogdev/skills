#!/usr/bin/env node
// What uses each file a change touches, so a risk rating can tell a change to one screen from one that reaches the
// whole app. It matches import specifiers by file name, so the counts are close, not exact.
// Usage: reach.ts [base]   (the current branch with its uncommitted changes, against base; prints JSON)

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { area, importPattern, isDoc, isLockfile, isShared, isTest, pointsAt } from './lib.ts';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);
const SAMPLE = 10;
// Past this many direct users the reach is already wide, so the second level is not worth the searches.
const SECOND_LEVEL_MAX = 10;

function die(message: string): never {
  console.error(`reach.ts: ${message}`);
  process.exit(1);
}

async function attempt(args: string[]): Promise<string | undefined> {
  try {
    const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
    return stdout.trim();
  } catch {
    return undefined;
  }
}

async function pickBase(arg: string | undefined): Promise<string> {
  const originHead = await attempt(['rev-parse', '--abbrev-ref', 'origin/HEAD']);
  const candidates = arg
    ? [arg, `origin/${arg}`]
    : [originHead, 'origin/main', 'origin/master', 'main', 'master'].filter((ref) => ref !== undefined);
  const found = await Promise.all(
    candidates.map(async (ref) => attempt(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])),
  );
  const index = found.findIndex((sha) => sha !== undefined);
  return candidates[index] ?? die(`no base found: tried ${candidates.join(', ')}`);
}

function lines(text: string | undefined): string[] {
  return (text ?? '').split('\n').filter(Boolean);
}

async function users(file: string): Promise<string[]> {
  const found = await attempt(['grep', '-o', '-I', '--untracked', '-E', '-e', importPattern(file)]);
  const hits = new Set<string>();
  for (const line of lines(found)) {
    const at = line.indexOf(':');
    const user = line.slice(0, at);
    const specifier = line.slice(at + 2, -1);
    if (user !== file && !isDoc(user) && pointsAt(specifier, user, file)) hits.add(user);
  }
  return [...hits];
}

async function reachOf(file: string) {
  const all = await users(file);
  const direct = all.filter((user) => !isTest(user));
  let second: number | null = null;
  if (direct.length <= SECOND_LEVEL_MAX) {
    const further = await Promise.all(direct.map(async (user) => users(user)));
    const seen = new Set([...direct, file]);
    second = new Set(further.flat().filter((user) => !isTest(user) && !seen.has(user))).size;
  }
  return {
    areas: [...new Set(direct.map((user) => area(user)))],
    path: file,
    sample: direct.slice(0, SAMPLE),
    shared: isShared(file),
    tests: all.filter((user) => isTest(user)),
    users: direct.length,
    usersOfUsers: second,
  };
}

async function main(): Promise<void> {
  const root = await attempt(['rev-parse', '--show-toplevel']);
  if (root === undefined) die('not inside a git repository');
  process.chdir(root);
  const base = await pickBase(process.argv[2]);
  const mergeBase = (await attempt(['merge-base', base, 'HEAD'])) ?? die(`no merge base with ${base}`);
  const changed = [
    ...new Set([
      ...lines(await attempt(['diff', '--name-only', mergeBase])),
      ...lines(await attempt(['ls-files', '--others', '--exclude-standard'])),
    ]),
  ].filter((file) => !isLockfile(file));
  const files = await Promise.all(changed.filter((file) => !isTest(file)).map(async (file) => reachOf(file)));
  console.log(JSON.stringify({ base, changedTests: changed.filter((file) => isTest(file)), files }, null, 2));
}

await main();
