import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

// stderr stays out of stdout, so a gh hint never lands in a body read back.
export async function gh(args: string[]): Promise<string> {
  const { stdout } = await run('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export async function git(args: string[]): Promise<string> {
  const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

export async function attempt<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch {
    return undefined;
  }
}

export function errText(error: unknown): string {
  const x = error as { stderr?: string; stdout?: string; message?: string };
  return (x.stderr || x.stdout || x.message || String(error)).trim().split('\n')[0];
}

export async function canPublishArtifacts(): Promise<boolean> {
  return /\bpr-artifact\b/u.test(await gh(['extension', 'list']));
}

export const TEMPLATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'docs/PULL_REQUEST_TEMPLATE.md',
  'pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
];

export const TEMPLATE_DIRS = ['.github/PULL_REQUEST_TEMPLATE', 'docs/PULL_REQUEST_TEMPLATE', 'PULL_REQUEST_TEMPLATE'];

export const GLOSSARIES = ['GLOSSARY.md', 'docs/GLOSSARY.md'];

// A link or image source that points at a file on this machine rather than at a URL or an anchor. Code is
// left out, since a link written there is an example, not a reference.
export function localRefs(text: string): string[] {
  const prose = text.replaceAll(/```[\s\S]*?```|`[^`\n]*`/gu, '');
  const refs = [...prose.matchAll(/\]\(\s*<?(?<link>[^)\s>]+)|\bsrc=["'](?<src>[^"']+)["']/gu)].map(
    (match) => match.groups?.link ?? match.groups?.src ?? '',
  );
  return [...new Set(refs.filter((ref) => !/^(?:[a-z][\w+.-]*:|#|\/\/)/iu.test(ref) || /^file:/iu.test(ref)))];
}

export function isRelative(ref: string): boolean {
  return ref.startsWith('./') || ref.startsWith('../');
}

// A path as it is on this machine, which means nothing on GitHub.
function isOnDisk(ref: string): boolean {
  return isRelative(ref) || /^(?:~?\/|file:)/iu.test(ref);
}

// The body links an artifact as [text](artifact:<name>) until its URL is known.
const ARTIFACT_LINK = /\(artifact:(?<name>[^)]+)\)/gu;

export function fillArtifactLinks(body: string, links: Map<string, string>): { body: string; missing: string[] } {
  const missing = new Set<string>();
  const filled = body.replaceAll(ARTIFACT_LINK, (whole, name: string) => {
    const url = links.get(name.trim());
    if (url) return `(${url})`;
    missing.add(name.trim());
    return whole;
  });
  return { body: filled, missing: [...missing] };
}

export interface Listed {
  name: string;
  updatedAt: string;
  url: string;
}

// Each name's newest artifact: another user's can share the name.
export function newestByName(listed: Listed[]): Map<string, string> {
  const sorted = listed.toSorted((first, second) => first.updatedAt.localeCompare(second.updatedAt));
  return new Map(sorted.map((artifact) => [artifact.name, artifact.url]));
}

// gh prints hints on stderr; a body read back with stderr merged carries them into the PR.
export function ghOutput(body: string): string[] {
  return [...body.matchAll(/^(?:hint: .*|.*gh event listen.*)$/gmu)].map((match) => match[0]);
}

// What must not be in a body on GitHub: a path that only resolves on this machine, gh CLI output, an unfilled link.
export function bodyProblems(body: string): string[] {
  return [
    ...localRefs(body)
      .filter((ref) => isOnDisk(ref))
      .map((ref) => `a local path is left in the body: ${ref}`),
    ...ghOutput(body).map((line) => `gh output is in the body: ${line}`),
    ...[...body.matchAll(ARTIFACT_LINK)].map((match) => `an artifact link is not filled in: ${match[0]}`),
  ];
}
