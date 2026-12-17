// Pure helpers for reach.ts: which changed files matter, what an import of each looks like, and where a file sits.

const LOCKFILE =
  /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|Gemfile\.lock|composer\.lock|poetry\.lock|uv\.lock|go\.sum)$/u;

const TEST =
  /(?:^|\/)(?:__tests__|__mocks__|tests?|e2e|cypress|playwright)\/|\.(?:test|spec|stories|story|cy)\.[^/]+$/u;

// Folders and files that other features build on, so a change there reaches past the screen it was made for.
const SHARED =
  /(?:^|\/)(?:components|ui|design-system|ds|shared|common|lib|libs|utils?|helpers|hooks|composables|stores?|styles?|theme|tokens|layouts?|router|routes|middleware|auth|i18n|locales|api|services|plugins|packages)\/|(?:^|\/)(?:package\.json|tailwind\.config\.[^/]+|vite\.config\.[^/]+|nuxt\.config\.[^/]+|next\.config\.[^/]+)$|\.(?:css|scss|sass|less)$/u;

const DOC = /\.(?:md|mdx|txt|rst|adoc)$/u;

export function isDoc(file: string): boolean {
  return DOC.test(file);
}

export function isLockfile(file: string): boolean {
  return LOCKFILE.test(file);
}

export function isTest(file: string): boolean {
  return TEST.test(file);
}

export function isShared(file: string): boolean {
  return SHARED.test(file);
}

// The last part of an import specifier that points at this file: its name without the extension, or its folder's
// name for an index file, which is imported by the folder.
export function importStem(file: string): string {
  const parts = file.split('/');
  const name = parts.at(-1) ?? file;
  const bare = name.replace(/\.[^.]+$/u, '');
  return bare === 'index' && parts.length > 1 ? (parts.at(-2) ?? bare) : bare;
}

function escapeRegex(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// An extended regex for git grep: a quoted specifier with a folder in it that ends at the stem, with or without an
// extension, such as './Button', '@/components/Button.vue' or '../button/index'.
export function importPattern(file: string): string {
  const stem = escapeRegex(importStem(file));
  return `['"\`][^'"\`[:space:]]*/${stem}(/index)?(\\.[A-Za-z0-9]+)?['"\`]`;
}

function withoutExtension(file: string): string {
  return file.replace(/\.[^./]+$/u, '').replace(/\/index$/u, '');
}

function normalise(parts: string[]): string {
  const out: string[] = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}

function lastTwo(file: string): string {
  return file.split('/').slice(-2).join('/');
}

// Whether a specifier found in `importer` points at `file`. A relative one must resolve to it. An alias or package
// path, such as '@/components/Button', must end in the same last two path parts.
export function pointsAt(specifier: string, importer: string, file: string): boolean {
  const target = withoutExtension(file);
  const spec = withoutExtension(specifier);
  if (spec.startsWith('.')) {
    const from = importer.split('/').slice(0, -1);
    return normalise([...from, ...spec.split('/')]) === target;
  }
  return lastTwo(spec) === lastTwo(target);
}

// The feature a file belongs to: its first two folders, or its first folder when it has only one.
export function area(file: string): string {
  const dirs = file.split('/').slice(0, -1);
  return dirs.slice(0, 2).join('/') || '.';
}

export type Reach = 'this screen' | 'one feature' | 'app-wide';
export type Proof = 'proven' | 'partly' | 'unproven';
export type Verdict = 'skip' | 'screenshot' | 'QA';

const ORDER: Verdict[] = ['skip', 'screenshot', 'QA'];
const TABLE: Record<Reach, Record<Proof, Verdict>> = {
  'app-wide': { partly: 'QA', proven: 'screenshot', unproven: 'QA' },
  'one feature': { partly: 'screenshot', proven: 'skip', unproven: 'QA' },
  'this screen': { partly: 'skip', proven: 'skip', unproven: 'screenshot' },
};

// The verdict table in SKILL.md, moved one cell toward QA for a sensitive change.
export function verdictFor(reach: Reach, proof: Proof, sensitive: boolean): Verdict {
  const cell = TABLE[reach][proof];
  return sensitive ? (ORDER[Math.min(ORDER.indexOf(cell) + 1, ORDER.length - 1)] ?? cell) : cell;
}
