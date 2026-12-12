import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

export class DieError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'DieError';
  }
}

export function die(prog: string, msg: string): never {
  throw new DieError(`${prog}: ${msg}`);
}

// No shell, so a body or an id never gets a chance to be parsed as one.
export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export function errText(e: unknown): string {
  const x = e as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(e)).trim().split('\n')[0];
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
  const found = REF_PATTERNS.flatMap((re) => text.matchAll(re).toArray()).toSorted((a, b) => a.index - b.index);
  return uniqueRefs(found.map((m) => ({ number: Number(m.groups!.number), repo: m.groups!.repo ?? repo })));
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
    .filter((r) => r.author === me && r.state !== 'PENDING' && r.commit && r.submittedAt)
    .toSorted((a, b) => b.submittedAt!.localeCompare(a.submittedAt!))[0];
}

export type Side = 'LEFT' | 'RIGHT';

// For each side, the lines GitHub accepts a comment on, mapped to the hunk they sit in.
export type Commentable = Record<Side, Map<number, number>>;

const HUNK = /^@@ -(?<left>\d+)(?:,\d+)? \+(?<right>\d+)(?:,\d+)? @@/u;

// Which sides a line of a hunk's body sits on: context lines are on both.
function sidesOf(line: string): { left: boolean; right: boolean } {
  return { left: line.startsWith('-') || line.startsWith(' '), right: line.startsWith('+') || line.startsWith(' ') };
}

export function commentableLines(patch = ''): Commentable {
  const out: Commentable = { LEFT: new Map(), RIGHT: new Map() };
  let hunk = -1;
  let left = 0;
  let right = 0;
  for (const line of patch.split('\n')) {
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

function isPositive(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) > 0;
}

function anchorErrors(c: Partial<DraftComment>): string[] {
  const rules: [boolean, string][] = [
    [!c.path, 'needs a path'],
    [!isPositive(c.line), 'needs a positive integer line'],
    [
      c.startLine !== undefined && !(isPositive(c.startLine) && c.startLine < c.line!),
      'startLine must be an integer before line',
    ],
    [!['LEFT', 'RIGHT', undefined].includes(c.side), 'side must be LEFT or RIGHT'],
  ];
  return rules.filter(([broken]) => broken).map(([, msg]) => msg);
}

function bodyErrors(c: Partial<DraftComment>): string[] {
  if (typeof c.body !== 'string' || c.body.trim() === '') return ['needs a body'];
  return c.side === 'LEFT' && SUGGESTION.test(c.body) ? ['a suggestion can only replace RIGHT-side lines'] : [];
}

export function draftErrors(draft: unknown): string[] {
  const d = draft as Partial<Draft> | null;
  if (typeof d?.body !== 'string' || !Array.isArray(d.comments)) {
    return ['the draft must be { "body": string, "comments": [...] }'];
  }
  return d.comments.flatMap((c: Partial<DraftComment> | null, i) => {
    const comment = c ?? {};
    return [...anchorErrors(comment), ...bodyErrors(comment)].map(
      (msg) => `comment #${i} (${comment.path}:${comment.line}): ${msg}`,
    );
  });
}

function anchored(c: DraftComment, files: Map<string, Commentable>): boolean {
  const side = files.get(c.path)?.[c.side ?? 'RIGHT'];
  const hunk = side?.get(c.line);
  if (hunk === undefined) return false;
  for (let n = c.startLine ?? c.line; n < c.line; n += 1) if (side!.get(n) !== hunk) return false;
  return true;
}

// Splits the comments into those GitHub will anchor and those it would reject the whole review for.
export function place(
  comments: DraftComment[],
  files: Map<string, Commentable>,
): { inline: DraftComment[]; moved: DraftComment[] } {
  const inline = comments.filter((c) => anchored(c, files));
  return { inline, moved: comments.filter((c) => !inline.includes(c)) };
}

// A moved comment keeps its place by naming it, and loses any suggestion block GitHub cannot apply there.
export function bodyWithMoved(body: string, moved: DraftComment[]): string {
  if (moved.length === 0) return body;
  const items = moved.map((c) => {
    const where = c.startLine === undefined ? `${c.line}` : `${c.startLine}-${c.line}`;
    const text = c.body.replaceAll('```suggestion', '```').trim();
    return `**\`${c.path}:${where}\`**\n\n${text}`;
  });
  return [body.trim(), ...items].filter(Boolean).join('\n\n---\n\n');
}

function reviewComment(c: DraftComment) {
  const side = c.side ?? 'RIGHT';
  const range = c.startLine === undefined ? {} : { start_line: c.startLine, start_side: side };
  return { body: c.body, line: c.line, path: c.path, side, ...range };
}

export function reviewPayload(commit: string, body: string, inline: DraftComment[]) {
  return { body, comments: inline.map((c) => reviewComment(c)), commit_id: commit, event: 'COMMENT' };
}
