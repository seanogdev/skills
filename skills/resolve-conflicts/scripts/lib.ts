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
export function sideRefs(op: Operation): { branch: string; other: string } {
  if (op === 'rebase') return { branch: 'REBASE_HEAD', other: 'HEAD' };
  if (op === 'cherry-pick') return { branch: 'HEAD', other: 'CHERRY_PICK_HEAD' };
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
export function conflictKind(xy: string, op: Operation): ConflictKind | undefined {
  const kinds = UNMERGED[xy];
  if (!kinds) return undefined;
  return op === 'rebase' ? kinds[1] : kinds[0];
}

export interface StatusEntry {
  xy: string;
  path: string;
}

export function parseStatus(porcelainZ: string): StatusEntry[] {
  const parts = porcelainZ.split('\0').filter((p) => p !== '');
  const out: StatusEntry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const xy = parts[i].slice(0, 2);
    out.push({ path: parts[i].slice(3), xy });
    if (/[RC]/u.test(xy)) i++;
  }
  return out;
}

export function isUnmerged(xy: string): boolean {
  return xy in UNMERGED;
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
    .filter((l) => l !== '')
    .map((l) => l.split(':').slice(0, 2).join(':'));
}

export function suggestStrategy(mergesFromBase: number, forcePushes: number | undefined): 'merge' | 'rebase' {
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
}

export function parseArgs(argv: string[]): Args {
  const out: Args = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--since') {
      out.since = argv[++i];
      if (!out.since) throw new Error('--since takes a commit');
    } else {
      rest.push(argv[i]);
    }
  }
  if (rest.length > 2) throw new Error(`too many arguments: ${rest.join(' ')}`);
  [out.target, out.base] = rest;
  return out;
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
export function reviewPlan(since: string, isAncestor: boolean, updateMerge: string | undefined): Review {
  if (!isAncestor) {
    return { commands: [`git range-diff ${since}...HEAD`], push: 'git push --force-with-lease', update: 'rebase' };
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
