import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { fakeGh } from './fake-gh.ts';
import type { Call } from './fake-gh.ts';

const PRUNE = path.join(import.meta.dirname, '../skills/git-cleanup/scripts/prune.ts');

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();
}

function repo(root: string, name: string, branches: string[]): string {
  const dir = path.join(root, name);
  mkdirSync(dir);
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(root, `${name}-origin.git`)]);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'remote', 'add', 'origin', path.join(root, `${name}-origin.git`));
  writeFileSync(path.join(dir, 'a.txt'), 'a\n');
  git(dir, 'add', 'a.txt');
  git(dir, 'commit', '-qm', 'a');
  git(dir, 'push', '-q', 'origin', 'main');
  git(dir, 'remote', 'set-head', 'origin', 'main');
  for (const branch of branches) {
    git(dir, 'checkout', '-qb', branch, 'main');
    writeFileSync(path.join(dir, `${branch}.txt`), `${branch}\n`);
    git(dir, 'add', '.');
    git(dir, 'commit', '-qm', branch);
  }
  git(dir, 'checkout', '-q', 'main');
  return dir;
}

function mostAtOnce(calls: Call[]): number {
  return Math.max(...calls.map((c) => calls.filter((d) => d.start < c.end && c.start < d.end).length));
}

test('prune.ts --repo looks up the PRs of several branches at once, and no more than its pool', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const branches = Array.from({ length: 12 }, (_, i) => `b${i}`);
  const gh = fakeGh([
    { match: ['auth', 'status'] },
    {
      delayMs: 300,
      match: ['pr', 'view'],
      stdout: JSON.stringify({ baseRefName: 'main', headRefOid: 'x', number: 1, state: 'OPEN' }),
    },
  ]);
  try {
    const dir = repo(root, 'one', branches);
    const out = execFileSync('node', [PRUNE, '--repo'], { cwd: dir, encoding: 'utf8', env: gh.env });
    for (const branch of branches) assert.match(out, new RegExp(`${branch} \\(1 ahead of main \\(PR OPEN\\)\\)`, 'u'));
    const views = gh.calls().filter((c) => c.args[0] === 'pr');
    assert.equal(views.length, branches.length);
    const most = mostAtOnce(views);
    assert.ok(most > 1 && most <= 8, `at most ${most} lookups at once`);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('prune.ts --all prints each repository whole', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  try {
    for (const name of ['r1', 'r2', 'r3']) repo(root, name, ['feature']);
    const out = execFileSync('node', [PRUNE, '--all', '--root', root], { encoding: 'utf8', env: gh.env });
    const blocks = out.split(/(?=^Repository: )/mu).slice(1);
    assert.equal(blocks.length, 3);
    for (const block of blocks) assert.equal(block.match(/[=]{3} Plan [=]{3}/gu)?.length, 1, block);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});
