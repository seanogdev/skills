export type Operation = 'merge' | 'rebase' | 'cherry-pick';

export type ConflictKind =
  | 'both-modified'
  | 'both-added'
  | 'both-deleted'
  | 'deleted-on-branch'
  | 'deleted-on-other'
  | 'added-on-branch'
  | 'added-on-other';

// "branch" is the work being brought up to date; "other" is what comes in (the base, or a picked commit).
export function sideRefs(operation: Operation): { branch: string; other: string } {
  if (operation === 'rebase') return { branch: 'REBASE_HEAD', other: 'HEAD' };
  if (operation === 'cherry-pick') return { branch: 'HEAD', other: 'CHERRY_PICK_HEAD' };
  return { branch: 'HEAD', other: 'MERGE_HEAD' };
}

const UNMERGED: Record<string, [ConflictKind, ConflictKind]> = {
  AA: ['both-added', 'both-added'],
  AU: ['added-on-branch', 'added-on-other'],
  DD: ['both-deleted', 'both-deleted'],
  DU: ['deleted-on-branch', 'deleted-on-other'],
  UA: ['added-on-other', 'added-on-branch'],
  UD: ['deleted-on-other', 'deleted-on-branch'],
  UU: ['both-modified', 'both-modified'],
};

// Git's "us" is HEAD, which during a rebase is the base, not the branch.
export function conflictKind(code: string, operation: Operation): ConflictKind | undefined {
  const kinds = UNMERGED[code];
  if (!kinds) return undefined;
  return operation === 'rebase' ? kinds[1] : kinds[0];
}

export interface StatusEntry {
  xy: string;
  path: string;
}

export function parseStatus(output: string): StatusEntry[] {
  const parts = output.split('\0').filter((part) => part !== '');
  const out: StatusEntry[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const xy = parts[i].slice(0, 2);
    out.push({ path: parts[i].slice(3), xy });
    if (/[RC]/u.test(xy)) i += 1;
  }
  return out;
}

// Reads `git log --format=%x00%h %s --name-only` into each path's one-line commits, newest first.
export function commitsByPath(log: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const entry of log.split('\0')) {
    const [summary, ...paths] = entry.split('\n').filter(Boolean);
    for (const path of paths) out.set(path, [...(out.get(path) ?? []), summary]);
  }
  return out;
}

export function isUnmerged(code: string): boolean {
  return code in UNMERGED;
}

const LOCKFILES = new Set([
  'bun.lock',
  'bun.lockb',
  'Cargo.lock',
  'composer.lock',
  'flake.lock',
  'Gemfile.lock',
  'go.sum',
  'mix.lock',
  'package-lock.json',
  'packages.lock.json',
  'Pipfile.lock',
  'pnpm-lock.yaml',
  'Podfile.lock',
  'poetry.lock',
  'uv.lock',
  'yarn.lock',
]);

export function isLockfile(path: string): boolean {
  return LOCKFILES.has(path.split('/').at(-1)!);
}

export function parseMarkers(grepOutput: string): string[] {
  return grepOutput
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split(':').slice(0, 2).join(':'));
}

export function suggestStrategy(mergesFromBase: number, forcePushes?: number): 'merge' | 'rebase' {
  return mergesFromBase === 0 && (forcePushes ?? 0) > 0 ? 'rebase' : 'merge';
}

export function pickBase(arg?: string, prBase?: string, originHead?: string): { base?: string; from?: string } {
  const fromArg = arg?.replace(/^origin\//u, '');
  if (fromArg) return { base: fromArg, from: 'argument' };
  if (prBase) return { base: prBase, from: 'pr' };
  const fromRemote = originHead?.replace(/^(?:refs\/remotes\/)?origin\//u, '');
  return fromRemote ? { base: fromRemote, from: 'default' } : {};
}

export interface Args {
  target?: string;
  base?: string;
  since?: string;
  history?: boolean;
  waitMergeable?: boolean;
}

export function parseArgs(argv: string[]): Args {
  const out: Args = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--since') {
      i += 1;
      out.since = argv[i];
      if (!out.since) throw new Error('--since takes a commit');
    } else if (argv[i] === '--history') {
      out.history = true;
    } else if (argv[i] === '--wait-mergeable') {
      out.waitMergeable = true;
    } else if (argv[i].startsWith('--')) {
      throw new Error(`unknown option: ${argv[i]}`);
    } else {
      rest.push(argv[i]);
    }
  }
  if (rest.length > 2) throw new Error(`too many arguments: ${rest.join(' ')}`);
  const [target, base] = rest;
  out.target = target;
  out.base = base;
  return out;
}

// git check-attr -z prints path, attribute and value, each ending in NUL.
export function generatedPaths(checkAttrZ: string): Set<string> {
  const parts = checkAttrZ.split('\0');
  const out = new Set<string>();
  for (let i = 0; i + 2 < parts.length; i += 3) {
    if (parts[i + 2] === 'set' || parts[i + 2] === 'true') out.add(parts[i]);
  }
  return out;
}

export function worktreeOf(porcelain: string, branch: string): string | undefined {
  for (const block of porcelain.split('\n\n')) {
    const lines = block.split('\n');
    if (lines.includes(`branch refs/heads/${branch}`)) return lines[0].replace(/^worktree /u, '');
  }
  return undefined;
}

export function isPrRef(target: string): boolean {
  return /^#?\d+$/u.test(target) || /\/pull\/\d+/u.test(target);
}

export interface Review {
  update: 'merge' | 'rebase' | 'none';
  commands: string[];
  push: string;
}

// updateMerge: the oldest merge commit after the old head on the first-parent line, if any.
export function reviewPlan(since: string, isAncestor: boolean, updateMerge?: string): Review {
  if (!isAncestor) {
    return {
      commands: [`git range-diff ${since}...HEAD`],
      // A fetch during the pass moves the ref the lease checks, and --force-if-includes still refuses.
      push: 'git push --force-with-lease --force-if-includes',
      update: 'rebase',
    };
  }
  if (updateMerge) {
    return {
      commands: [`git show --remerge-diff ${updateMerge}`, `git log -p ${updateMerge}..HEAD`],
      push: 'git push',
      update: 'merge',
    };
  }
  return { commands: [`git log -p ${since}..HEAD`], push: 'git push', update: 'none' };
}

export function errText(error: unknown): string {
  const x = error as { stderr?: string; message?: string };
  return (x.stderr || x.message || String(error)).trim().split('\n')[0];
}
