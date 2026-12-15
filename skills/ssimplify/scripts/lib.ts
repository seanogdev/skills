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

export async function git(args: string[], { raw = false } = {}): Promise<string> {
  const { stdout } = await run('git', args, { maxBuffer: 64 * 1024 * 1024 });
  return raw ? stdout : stdout.trim();
}

export function isPrRef(arg: string): boolean {
  return /^#?\d+$/u.test(arg) || /^https:\/\/[^/]+\/[^/]+\/[^/]+\/pull\/\d+/u.test(arg);
}

export interface WorkArgs {
  dir: string;
  paths: string[];
  target?: string;
}

export function parseWorkArgs(argv: string[]): WorkArgs {
  const split = argv.indexOf('--');
  const positionals = split === -1 ? argv : argv.slice(0, split);
  const paths = split === -1 ? [] : argv.slice(split + 1);
  const unknown = positionals.find((arg) => arg.startsWith('-'));
  if (unknown) throw new Error(`unknown option: ${unknown}`);
  const [dir, target, ...extra] = positionals;
  if (!dir) throw new Error('usage: work.ts <dir> [PR | branch] [-- <path>...]');
  if (extra.length > 0) throw new Error(`too many arguments: ${extra.join(' ')}`);
  return { dir, paths, target };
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
