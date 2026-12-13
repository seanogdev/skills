import { parseArgs } from 'node:util';

export type Kind = 'MERGED' | 'PUSHED' | 'REVIEW' | 'KEEP';

export interface PullRequest {
  state: string;
  baseRefName: string;
  number: number;
  headRefOid: string;
}

export interface Verdict {
  detail: string;
  kind: Kind;
}

export type Scope = 'branch' | 'repo' | 'all';

export interface Options {
  apply: boolean;
  base: string;
  forceDirty: boolean;
  help: boolean;
  named: string;
  roots: string[];
  scope: Scope;
  useGh: boolean;
}

// An error message for the user, or the options.
export function readArgs(argv: string[]): Options | string {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        all: { type: 'boolean' },
        apply: { type: 'boolean' },
        base: { type: 'string' },
        branch: { type: 'string' },
        'force-dirty': { type: 'boolean' },
        help: { short: 'h', type: 'boolean' },
        'no-gh': { type: 'boolean' },
        repo: { type: 'boolean' },
        root: { multiple: true, type: 'string' },
      },
    }));
  } catch (error) {
    return (error as Error).message;
  }
  let scope: Scope = 'branch';
  if (values.repo) scope = 'repo';
  if (values.all) scope = 'all';
  const base = values.base ?? '';
  if (scope === 'all' && base) return '--base names one repository; it does not combine with --all';
  return {
    apply: scope === 'branch' || Boolean(values.apply),
    base,
    forceDirty: Boolean(values['force-dirty']),
    help: Boolean(values.help),
    named: values.branch ?? '',
    roots: values.root ?? [],
    scope,
    useGh: !values['no-gh'],
  };
}

// The flags a --all run hands to each repository's --repo run.
export function repoFlags(options: Options): string[] {
  return [
    ...(options.apply ? ['--apply'] : []),
    ...(options.forceDirty ? ['--force-dirty'] : []),
    ...(options.useGh ? [] : ['--no-gh']),
  ];
}

// A remote-tracking ref such as origin/release/1.2 stands for the local branch release/1.2.
export function localName(ref: string, remotes: string[]): string {
  const slash = ref.indexOf('/');
  return slash > 0 && remotes.includes(ref.slice(0, slash)) ? ref.slice(slash + 1) : ref;
}

export function parseWorktrees(porcelain: string): { root: string; byBranch: Map<string, string> } {
  const byBranch = new Map<string, string>();
  let root = '';
  let current = '';
  for (const line of porcelain.split('\n')) {
    if (line.startsWith('worktree ')) {
      current = line.slice('worktree '.length);
      root ||= current;
    } else if (line.startsWith('branch refs/heads/')) {
      byBranch.set(line.slice('branch refs/heads/'.length), current);
    }
  }
  return { byBranch, root };
}

export function errText(error: unknown): string {
  const x = error as { stderr?: string; message?: string };
  return (x.stderr || x.message || String(error)).trim().split('\n')[0];
}

export function isNoPr(message: string): boolean {
  return /no pull requests found/iu.test(message);
}

// The git reads a verdict needs, so a test can answer them without a repository.
export interface Refs {
  tip: (branch: string) => string;
  exists: (ref: string) => boolean;
  isAncestor: (branch: string, ref: string) => boolean;
  upstream: (branch: string) => string | undefined;
  count: (range: string) => string | undefined;
}

export interface Context {
  base: string;
  baseName: string;
  scope: Scope;
  refs: Refs;
}

function mergedPullRequest(branch: string, pr: PullRequest, refs: Refs): Verdict {
  // A local tip other than the merged head means unpushed commits that -D would drop.
  const merged = `PR #${pr.number} merged into ${pr.baseRefName}`;
  if (pr.headRefOid && refs.tip(branch) === pr.headRefOid) return { detail: merged, kind: 'MERGED' };
  return {
    detail: `${merged}, but local tip differs from merged head (unpushed commits?) — delete by hand`,
    kind: 'REVIEW',
  };
}

function aheadOf(branch: string, pr: PullRequest | undefined, { base, baseName, refs }: Context): Verdict {
  const prBase = pr?.baseRefName;
  const state = pr?.state;
  const ref = prBase && refs.exists(`origin/${prBase}`) ? `origin/${prBase}` : base;
  const ahead = refs.count(`${ref}..${branch}`) ?? '?';
  if (ref === base) return { detail: `${ahead} ahead of ${baseName}${state ? ` (PR ${state})` : ''}`, kind: 'KEEP' };
  return { detail: `${ahead} ahead of ${prBase} (PR base${state ? `, ${state}` : ''})`, kind: 'KEEP' };
}

// The one branch of the default scope is done once the remote holds each of its commits, merged or not.
function pushed(branch: string, pr: PullRequest | undefined, { scope, refs }: Context): Verdict | undefined {
  if (scope !== 'branch') return undefined;
  const ref = refs.exists(`origin/${branch}`) ? `origin/${branch}` : refs.upstream(branch);
  if (!ref || !refs.isAncestor(branch, ref)) return undefined;
  return { detail: `every commit is on ${ref}${pr ? ` (PR #${pr.number} ${pr.state})` : ''}`, kind: 'PUSHED' };
}

export function classify(branch: string, pr: PullRequest | undefined, context: Context): Verdict {
  if (pr?.state === 'MERGED') return mergedPullRequest(branch, pr, context.refs);
  if (context.refs.isAncestor(branch, context.base)) return { detail: `ancestor of ${context.base}`, kind: 'MERGED' };
  return pushed(branch, pr, context) ?? aheadOf(branch, pr, context);
}
