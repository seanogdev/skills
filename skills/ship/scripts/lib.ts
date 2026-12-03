import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload correctly; the sync-return overload it's flagging against is unreachable here
const run = promisify(execFile);

export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export async function git(args: string[], { raw = false } = {}): Promise<string> {
  const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
  return raw ? stdout : stdout.trim();
}

export async function attempt<T>(f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch {
    return undefined;
  }
}

export function errText(e: unknown): string {
  const x = e as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(e)).trim().split('\n')[0];
}

export const WATCH_DAYS = 7;

export const TEMPLATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'docs/PULL_REQUEST_TEMPLATE.md',
  'pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
];

export function pickBase(arg?: string, prBase?: string, originHead?: string): string | undefined {
  const fromArg = arg?.replace(/^origin\//, '');
  return fromArg || prBase || originHead?.replace(/^(refs\/remotes\/)?origin\//, '') || undefined;
}

export interface Change {
  path: string;
  status: string;
  hold?: 'secret' | 'rules';
}

export function parseStatus(porcelainZ: string): Change[] {
  const parts = porcelainZ.split('\0').filter((p) => p !== '');
  const out: Change[] = [];
  for (let i = 0; i < parts.length; i++) {
    const status = parts[i].slice(0, 2);
    const path = parts[i].slice(3);
    if (/[RC]/.test(status)) i++;
    const hold = holdReason(path);
    out.push(hold ? { hold, path, status } : { path, status });
  }
  return out;
}

const SECRET = [
  /(^|\/)\.env(\.(?!example$|sample$|template$)[^/]*)?$/,
  /\.(pem|key|p12|pfx|keystore|jks)$/,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/,
  /(^|\/)(credentials|secrets?)\.[^/]+$/,
  /(^|\/)\.(npmrc|pypirc|netrc)$/,
];

const RULES = [
  /^\.github\//,
  /(^|\/)CODEOWNERS$/,
  /(^|\/)(AGENTS|CLAUDE)(\.local)?\.md$/,
  /(^|\/)\.claude\//,
  /(^|\/)\.mcp\.json$/,
  /^\.(husky|githooks)\//,
  /^(lefthook(-local)?\.ya?ml|\.gitlab-ci\.yml|\.pre-commit-config\.yaml)$/,
];

export function holdReason(path: string): Change['hold'] {
  if (SECRET.some((r) => r.test(path))) return 'secret';
  if (RULES.some((r) => r.test(path))) return 'rules';
  return undefined;
}

export interface PrRef {
  owner: string;
  repo: string;
  number: number;
}

export function parsePrUrl(url: string): PrRef | undefined {
  const m = /^https:\/\/[^/]+\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<number>\d+)/.exec(url);
  const g = m?.groups;
  return g ? { number: Number(g.number), owner: g.owner, repo: g.repo } : undefined;
}

export const QUERY = `query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){
  state mergeable headRefOid
  comments{totalCount} reviews{totalCount}
  reviewThreads(first:100){nodes{comments{totalCount}}}
  commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{
    ... on CheckRun{name conclusion}
    ... on StatusContext{context state}
  }}}}}}
}}}`;

type Context = { name: string; conclusion: string | null } | { context: string; state: string };

export interface GqlPr {
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  headRefOid: string;
  comments: { totalCount: number };
  reviews: { totalCount: number };
  reviewThreads: { nodes: { comments: { totalCount: number } }[] };
  commits: {
    nodes: { commit: { statusCheckRollup: { contexts: { nodes: Context[] } } | null } }[];
  };
}

const FAILED = new Set(['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);

export interface Snapshot {
  state: GqlPr['state'];
  mergeable: GqlPr['mergeable'];
  head: string;
  comments: number;
  failingChecks: string;
}

function failedName(c: Context): string[] {
  if ('name' in c) return c.conclusion !== null && FAILED.has(c.conclusion) ? [c.name] : [];
  return FAILED.has(c.state) ? [c.context] : [];
}

export function toSnapshot(pr: GqlPr): Snapshot {
  const contexts = pr.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? [];
  const failing = contexts.flatMap((c) => failedName(c));
  return {
    comments:
      pr.comments.totalCount +
      pr.reviews.totalCount +
      pr.reviewThreads.nodes.reduce((n, t) => n + t.comments.totalCount, 0),
    failingChecks: [...new Set(failing)].toSorted().join(','),
    head: pr.headRefOid,
    mergeable: pr.mergeable,
    state: pr.state,
  };
}

export type Step = { exit: string } | { baseline: Snapshot };

export function step(baseline: Snapshot | undefined, now: Snapshot): Step {
  if (now.state === 'MERGED') return { exit: 'merged' };
  if (now.state === 'CLOSED') return { exit: 'closed' };
  if (baseline === undefined) return { baseline: now };

  const base =
    baseline.mergeable === 'UNKNOWN' && now.mergeable === 'MERGEABLE'
      ? { ...baseline, mergeable: now.mergeable }
      : baseline;
  const seen = now.mergeable === 'UNKNOWN' ? { ...now, mergeable: base.mergeable } : now;

  const changed = (Object.keys(seen) as (keyof Snapshot)[]).flatMap((k) =>
    seen[k] === base[k] ? [] : [`changed: ${k}: '${base[k]}' -> '${seen[k]}'`],
  );
  return changed.length > 0 ? { exit: changed.join('\n') } : { baseline: base };
}
