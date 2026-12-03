#!/usr/bin/env node
// Make sure a shared branch exists on origin, creating it from the default branch when it does not.
// Prints "ready existing" or "ready created"; on failure "blocked: <reason>" and exit code 1.
// Leaves the local branch and working tree as they are.
// Usage: shared-branch.ts <branch> <default branch>

import { execFileSync } from 'node:child_process';

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function exists(ref: string): boolean {
  try {
    git('rev-parse', '--verify', '--quiet', ref);
    return true;
  } catch {
    return false;
  }
}

const [branch, base] = process.argv.slice(2);
if (!branch || !base) {
  console.error('usage: shared-branch.ts <branch> <default branch>');
  process.exit(2);
}

try {
  git('fetch', '--quiet', 'origin');
  if (exists(`refs/remotes/origin/${branch}`)) {
    console.log('ready existing');
  } else {
    if (!exists(`refs/remotes/origin/${base}`)) throw new Error(`origin/${base} does not exist`);
    git('push', '--quiet', 'origin', `refs/remotes/origin/${base}:refs/heads/${branch}`);
    git('fetch', '--quiet', 'origin', branch);
    console.log('ready created');
  }
} catch (error) {
  const e = error as { stderr?: string; message?: string };
  console.log(`blocked: ${(e.stderr || e.message || String(error)).trim().split('\n')[0]}`);
  process.exit(1);
}
