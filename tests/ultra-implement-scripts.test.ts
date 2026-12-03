import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

const SCRIPTS = new URL('../skills/ultra-implement/scripts/', import.meta.url).pathname;

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function setup(): { root: string; clone: string } {
  const root = mkdtempSync(join(tmpdir(), 'ultra-implement-'));
  const remote = join(root, 'remote.git');
  const clone = join(root, 'clone');
  git(root, 'init', '-q', '--bare', '-b', 'main', remote);
  git(root, 'clone', '-q', remote, clone);
  writeFileSync(join(clone, 'a.txt'), 'a\n');
  git(clone, 'add', '.');
  git(clone, 'commit', '-qm', 'start');
  git(clone, 'push', '-q', 'origin', 'main');
  return { clone, root };
}

function run(cwd: string, script: string, ...args: string[]) {
  return spawnSync('node', [join(SCRIPTS, script), ...args], { cwd, encoding: 'utf8' });
}

test('shared-branch.ts creates the branch from the default branch once, then reuses it', () => {
  const { clone, root } = setup();
  try {
    const created = run(clone, 'shared-branch.ts', 'feature', 'main');
    assert.equal(created.stdout.trim(), 'ready created');
    assert.equal(git(clone, 'rev-parse', 'origin/feature'), git(clone, 'rev-parse', 'origin/main'));
    assert.equal(git(clone, 'branch', '--show-current'), 'main');
    assert.equal(run(clone, 'shared-branch.ts', 'feature', 'main').stdout.trim(), 'ready existing');
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test('shared-branch.ts reports blocked when the default branch is missing', () => {
  const { clone, root } = setup();
  try {
    const result = run(clone, 'shared-branch.ts', 'feature', 'nope');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /^blocked: origin\/nope does not exist/u);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test('stop-before.ts stops the process tree and removes the worktree', async () => {
  const { clone, root } = setup();
  try {
    const worktree = join(root, 'before');
    git(clone, 'worktree', 'add', '-q', '--detach', worktree, 'main');
    // Detached as the preflight starts it, so its parent is not this test and nothing leaves a zombie.
    const pid = Number(
      execFileSync('sh', ['-c', '(sleep 60 & sleep 60 & wait) >/dev/null 2>&1 & echo $!'], { encoding: 'utf8' }),
    );
    await setTimeout(200);
    const child = execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' })
      .trim()
      .split('\n');
    assert.equal(child.length, 2);

    const result = run(clone, 'stop-before.ts', String(pid), worktree);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /stopped 3 processes/u);
    for (const p of [pid, ...child.map(Number)]) {
      assert.throws(() => process.kill(p, 0));
    }
    assert.equal(existsSync(worktree), false);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
