import { execFile } from 'node:child_process';
import { parseArgs, promisify } from 'node:util';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

export class DieError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'DieError';
  }
}

export function die(program: string, message: string): never {
  throw new DieError(`${program}: ${message}`);
}

// No shell, so a body or an id never gets a chance to be parsed as one.
export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export function errText(error: unknown): string {
  const x = error as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(error)).trim().split('\n')[0];
}

export interface PrTarget {
  number: number;
  owner: string;
  repo: string;
}

// A PR number or github.com url names its PR without a `gh pr view` round trip. For a number, gh fills
// {owner} and {repo} in from the checkout, as `gh pr view` would.
export function prTarget(arg: string | undefined): PrTarget | undefined {
  if (arg === undefined) return undefined;
  if (/^#?\d+$/u.test(arg)) return { number: Number(arg.replace('#', '')), owner: '{owner}', repo: '{repo}' };
  const groups = /^https:\/\/github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<number>\d+)/u.exec(arg)?.groups;
  return groups && { number: Number(groups.number), owner: groups.owner, repo: groups.repo };
}

// Only -F fills a placeholder in, and only -f keeps a name like "123" a string.
export function ghField(key: string, value: string): string[] {
  return [/^\{(?:owner|repo)\}$/u.test(value) ? '-F' : '-f', `${key}=${value}`];
}

export interface Ref {
  repo: string;
  number: number;
}

const REF_PATTERNS = [
  /(?<![\w/])(?<repo>[\w.-]+\/[\w.-]+)?#(?<number>\d+)\b/gu,
  /https:\/\/github\.com\/(?<repo>[\w.-]+\/[\w.-]+)\/(?:pull|issues)\/(?<number>\d+)\b/gu,
];

// Drops repeats, keeping each ref where it first appears.
export function uniqueRefs(refs: Ref[]): Ref[] {
  const seen = new Map<string, Ref>();
  for (const ref of refs) {
    const key = `${ref.repo.toLowerCase()}#${ref.number}`;
    if (!seen.has(key)) seen.set(key, ref);
  }
  return [...seen.values()];
}

// Every PR or issue a text links, by #n, owner/repo#n or URL, in the order first seen.
export function refsIn(text: string, repo: string): Ref[] {
  const found = REF_PATTERNS.flatMap((pattern) => text.matchAll(pattern).toArray()).toSorted(
    (first, second) => first.index - second.index,
  );
  return uniqueRefs(found.map((match) => ({ number: Number(match.groups!.number), repo: match.groups!.repo ?? repo })));
}

export interface Review {
  author?: string;
  body: string;
  commit?: string;
  state: string;
  submittedAt?: string;
  url: string;
}

// The newest submitted review by me on the PR: where a re-review starts.
export function lastReview(reviews: Review[], me: string): Review | undefined {
  return reviews
    .filter((review) => review.author === me && review.state !== 'PENDING' && review.commit && review.submittedAt)
    .toSorted((first, second) => second.submittedAt!.localeCompare(first.submittedAt!))[0];
}

export type Side = 'LEFT' | 'RIGHT';

// For each side, the lines GitHub accepts a comment on, mapped to the hunk they sit in.
export type Commentable = Record<Side, Map<number, number>>;

const HUNK = /^@@ -(?<left>\d+)(?:,\d+)? \+(?<right>\d+)(?:,\d+)? @@/u;

// Which sides a line of a hunk's body sits on: context lines are on both.
function sidesOf(line: string): { left: boolean; right: boolean } {
  return { left: line.startsWith('-') || line.startsWith(' '), right: line.startsWith('+') || line.startsWith(' ') };
}

export function commentableLines(patch?: string | null): Commentable {
  const out: Commentable = { LEFT: new Map(), RIGHT: new Map() };
  let hunk = -1;
  let left = 0;
  let right = 0;
  for (const line of (patch ?? '').split('\n')) {
    const header = HUNK.exec(line)?.groups;
    if (header) {
      hunk += 1;
      left = Number(header.left);
      right = Number(header.right);
    } else if (hunk >= 0) {
      const sides = sidesOf(line);
      if (sides.left) out.LEFT.set(left, hunk);
      if (sides.right) out.RIGHT.set(right, hunk);
      left += Number(sides.left);
      right += Number(sides.right);
    }
  }
  return out;
}

export interface DraftComment {
  body: string;
  line: number;
  path: string;
  side?: Side;
  startLine?: number;
}

export interface Draft {
  body: string;
  comments: DraftComment[];
}

const SUGGESTION = /```suggestion/u;

function isPositive(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

function anchorErrors(comment: Partial<DraftComment>): string[] {
  const rules: [boolean, string][] = [
    [!comment.path, 'needs a path'],
    [!isPositive(comment.line), 'needs a positive integer line'],
    [
      comment.startLine !== undefined && !(isPositive(comment.startLine) && comment.startLine < comment.line!),
      'startLine must be an integer before line',
    ],
    [!['LEFT', 'RIGHT', undefined].includes(comment.side), 'side must be LEFT or RIGHT'],
  ];
  return rules.filter(([broken]) => broken).map(([, msg]) => msg);
}

function bodyErrors(comment: Partial<DraftComment>): string[] {
  if (typeof comment.body !== 'string' || comment.body.trim() === '') return ['needs a body'];
  return comment.side === 'LEFT' && SUGGESTION.test(comment.body)
    ? ['a suggestion can only replace RIGHT-side lines']
    : [];
}

export function draftErrors(draft: unknown): string[] {
  const d = draft as Partial<Draft> | null;
  if (typeof d?.body !== 'string' || !Array.isArray(d.comments)) {
    return ['the draft must be { "body": string, "comments": [...] }'];
  }
  return d.comments.flatMap((entry: Partial<DraftComment> | null, index) => {
    const comment = entry ?? {};
    return [...anchorErrors(comment), ...bodyErrors(comment)].map(
      (message) => `comment #${index} (${comment.path}:${comment.line}): ${message}`,
    );
  });
}

function anchored(comment: DraftComment, files: Map<string, Commentable>): boolean {
  const side = files.get(comment.path)?.[comment.side ?? 'RIGHT'];
  const hunk = side?.get(comment.line);
  if (hunk === undefined) return false;
  for (let n = comment.startLine ?? comment.line; n < comment.line; n += 1) if (side!.get(n) !== hunk) return false;
  return true;
}

// Splits the comments into those GitHub will anchor and those it would reject the whole review for.
export function place(
  comments: DraftComment[],
  files: Map<string, Commentable>,
): { inline: DraftComment[]; moved: DraftComment[] } {
  const inline = comments.filter((comment) => anchored(comment, files));
  return { inline, moved: comments.filter((comment) => !inline.includes(comment)) };
}

// A moved comment keeps its place by naming it, and loses any suggestion block GitHub cannot apply there.
export function bodyWithMoved(body: string, moved: DraftComment[]): string {
  if (moved.length === 0) return body;
  const items = moved.map((comment) => {
    const where = comment.startLine === undefined ? `${comment.line}` : `${comment.startLine}-${comment.line}`;
    const text = comment.body.replaceAll('```suggestion', '```').trim();
    return `**\`${comment.path}:${where}\`**\n\n${text}`;
  });
  return [body.trim(), ...items].filter(Boolean).join('\n\n---\n\n');
}

function reviewComment(comment: DraftComment) {
  const side = comment.side ?? 'RIGHT';
  const range = comment.startLine === undefined ? {} : { start_line: comment.startLine, start_side: side };
  return { body: comment.body, line: comment.line, path: comment.path, side, ...range };
}

export function reviewPayload(commit: string, body: string, inline: DraftComment[]) {
  return { body, comments: inline.map((comment) => reviewComment(comment)), commit_id: commit, event: 'COMMENT' };
}

export async function git(args: string[], { raw = false } = {}): Promise<string> {
  const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
  return raw ? stdout : stdout.trim();
}

export function isPrRef(arg: string): boolean {
  return /^#?\d+$/u.test(arg) || /^https:\/\/[^/]+\/[^/]+\/[^/]+\/pull\/\d+/u.test(arg);
}

export interface WorkArgs {
  base?: string;
  dir: string;
  paths: string[];
  target?: string;
}

export function parseWorkArgs(argv: string[]): WorkArgs {
  const split = argv.indexOf('--');
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: split === -1 ? argv : argv.slice(0, split),
    options: { base: { type: 'string' } },
  });
  const paths = split === -1 ? [] : argv.slice(split + 1);
  const [dir, target, ...extra] = positionals;
  if (!dir) throw new Error('usage: work.ts <dir> [PR | branch] [--base <ref>] [-- <path>...]');
  if (extra.length > 0) throw new Error(`too many arguments: ${extra.join(' ')}`);
  return { base: values.base, dir, paths, target };
}

// The refs that can be the base, best first: the remote's default branch, then the usual local names.
export function baseCandidates(branch: string, originHead?: string): string[] {
  const names = [originHead, 'main', 'master', 'origin/main', 'origin/master'].filter(
    (name): name is string => Boolean(name) && name !== branch,
  );
  return [...new Set(names)];
}

// Whether every commit is the user's: a branch with no commits holds only their uncommitted work.
export function allMine(emails: string[], me?: string): boolean {
  if (emails.length === 0) return true;
  return me !== undefined && emails.every((email) => email.toLowerCase() === me.toLowerCase());
}
