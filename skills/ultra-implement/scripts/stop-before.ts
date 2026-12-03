#!/usr/bin/env node
// Stop the before server's process and every process under it, then remove its worktree.
// Usage: stop-before.ts <pid> <worktree>

import { execFileSync } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';

function children(pid: number): number[] {
  try {
    const out = execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).trim();
    return out.split('\n').filter(Boolean).map(Number);
  } catch {
    return [];
  }
}

function tree(pid: number): number[] {
  return [pid, ...children(pid).flatMap((c) => tree(c))];
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signal(pids: number[], sig: NodeJS.Signals): void {
  for (const p of pids) {
    try {
      process.kill(p, sig);
    } catch {
      // Already gone.
    }
  }
}

const [pidArg, worktree] = process.argv.slice(2);
const pid = Number(pidArg);
if (!Number.isInteger(pid) || pid <= 1 || !worktree) {
  console.error('usage: stop-before.ts <pid> <worktree>');
  process.exit(2);
}

const pids = tree(pid);
signal(pids, 'SIGTERM');
for (let i = 0; i < 20 && pids.some((p) => alive(p)); i++) await setTimeout(250);
const left = pids.filter((p) => alive(p));
signal(left, 'SIGKILL');
console.log(
  `stopped ${pids.length} process${pids.length === 1 ? '' : 'es'}${left.length > 0 ? `, ${left.length} killed` : ''}`,
);

try {
  execFileSync('git', ['worktree', 'remove', '--force', worktree], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  console.log(`removed ${worktree}`);
} catch (error) {
  const e = error as { stderr?: string; message?: string };
  console.log(`failed to remove ${worktree}: ${(e.stderr || e.message || String(error)).trim().split('\n')[0]}`);
  process.exit(1);
}
