/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  classify,
  localName,
  parseWorktrees,
  programsIn,
  readArgs,
  repoFlags,
  terminalPrograms,
} from '../../skills/stidy/scripts/lib.ts';
import type { Context, Refs } from '../../skills/stidy/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';
import type { Call } from '../_shared/fake-gh.ts';
import git from '../_shared/git.ts';

const PRUNE = path.join(import.meta.dirname, '../../skills/stidy/scripts/prune.ts');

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
  return Math.max(...calls.map((c) => calls.filter((d) => d.start <= c.start && c.start < d.end).length));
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

test('prune.ts --all searches a root whose own name starts with a dot, but no hidden folder under it', () => {
  const root = path.join(mkdtempSync(path.join(tmpdir(), 'prune-')), '.config');
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  try {
    mkdirSync(path.join(root, '.cache'), { recursive: true });
    repo(root, 'seen', []);
    repo(path.join(root, '.cache'), 'hidden', []);
    const out = execFileSync('node', [PRUNE, '--all', '--root', root], { encoding: 'utf8', env: gh.env });
    assert.match(out, /Found 1 repositories/u);
  } finally {
    gh.cleanup();
    rmSync(path.dirname(root), { force: true, recursive: true });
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

test('readArgs reads the scope, and refuses --base with --all', () => {
  const branch = readArgs([]);
  assert.ok(typeof branch !== 'string');
  assert.equal(branch.scope, 'branch');
  assert.equal(branch.apply, true);
  const all = readArgs(['--all', '--root', 'a', '--root', 'b', '--no-gh']);
  assert.ok(typeof all !== 'string');
  assert.deepEqual([all.scope, all.apply, all.roots], ['all', false, ['a', 'b']]);
  assert.deepEqual(repoFlags(all), ['--no-gh']);
  assert.equal(typeof readArgs(['--all', '--base', 'origin/main']), 'string');
  assert.equal(typeof readArgs(['--nope']), 'string');
});

test('localName strips only a remote name from the base', () => {
  assert.equal(localName('origin/release/1.2', ['origin']), 'release/1.2');
  assert.equal(localName('release/1.2', ['origin']), 'release/1.2');
  assert.equal(localName('upstream/main', ['origin', 'upstream']), 'main');
});

test('parseWorktrees takes the first worktree as the root and maps each branch to its worktree', () => {
  const porcelain = 'worktree /r\nHEAD a\nbranch refs/heads/main\n\nworktree /r-x\nHEAD b\nbranch refs/heads/x\n';
  const { root, byBranch } = parseWorktrees(porcelain);
  assert.equal(root, '/r');
  assert.deepEqual(
    [...byBranch],
    [
      ['main', '/r'],
      ['x', '/r-x'],
    ],
  );
});

function context(overrides: Partial<Refs> = {}, scope: Context['scope'] = 'branch'): Context {
  const refs: Refs = {
    count: () => '2',
    exists: () => false,
    isAncestor: () => false,
    tip: () => 'local',
    upstream: (): string | undefined => undefined,
    ...overrides,
  };
  return { base: 'origin/main', baseName: 'main', refs, scope };
}

test('classify deletes a merged PR only when the local tip is the merged head', () => {
  const pr = { baseRefName: 'main', headRefOid: 'merged', number: 3, state: 'MERGED' };
  assert.equal(classify('b', pr, context({ tip: () => 'merged' })).kind, 'MERGED');
  assert.equal(classify('b', pr, context()).kind, 'REVIEW');
});

test('classify counts a pushed branch only in the default scope', () => {
  const refs = {
    exists: (ref: string) => ref === 'origin/b',
    isAncestor: (_: string, ref: string) => ref === 'origin/b',
  };
  assert.equal(classify('b', undefined, context(refs)).kind, 'PUSHED');
  assert.deepEqual(classify('b', undefined, context(refs, 'repo')), { detail: '2 ahead of main', kind: 'KEEP' });
});

test('prune.ts warns when gh fails for a branch, and the git checks decide it', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([
    { match: ['auth', 'status'] },
    { code: 1, match: ['pr', 'view', 'gone'], stderr: 'no pull requests found for branch "gone"' },
    { code: 1, match: ['pr', 'view', 'flaky'], stderr: 'HTTP 502: Bad Gateway' },
  ]);
  try {
    const dir = repo(root, 'one', ['gone', 'flaky']);
    const out = execFileSync('node', [PRUNE, '--repo'], { cwd: dir, encoding: 'utf8', env: gh.env });
    assert.match(out, /warn: gh pr view failed for 1 branch\(es\)/u);
    assert.match(out, /flaky: HTTP 502: Bad Gateway/u);
    assert.doesNotMatch(out, /gone: no pull requests/u);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('prune.ts leaves the branch alone when the switch off it fails', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  try {
    const dir = repo(root, 'one', []);
    git(dir, 'branch', 'old');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'later');
    git(dir, 'push', '-q', 'origin', 'main');
    git(dir, 'switch', '-q', 'old');
    // Git refuses to switch to a branch that another worktree has checked out.
    git(dir, 'worktree', 'add', '-q', path.join(root, 'elsewhere'), 'main');
    const tip = git(dir, 'rev-parse', 'old');
    const out = execFileSync('node', [PRUNE], {
      cwd: dir,
      encoding: 'utf8',
      env: gh.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(git(dir, 'rev-parse', 'old'), tip);
    assert.match(out, /FAILED switch to main: kept old/u);
    assert.doesNotMatch(out, /FAILED branch/u);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('prune.ts takes a branch for pushed by its upstream only when that is on a remote', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  try {
    const dir = repo(root, 'one', ['parent']);
    git(dir, 'branch', '--track', 'child', 'parent');
    const prune = [PRUNE, '--branch', 'child'];
    const kept = execFileSync('node', prune, { cwd: dir, encoding: 'utf8', env: gh.env });
    assert.doesNotMatch(kept, /deleted branch/u);
    git(dir, 'push', '-q', 'origin', 'parent');
    git(dir, 'branch', '-u', 'origin/parent', 'child');
    const gone = execFileSync('node', prune, { cwd: dir, encoding: 'utf8', env: gh.env });
    assert.match(gone, /every commit is on origin\/parent/u);
    assert.match(gone, /deleted branch: child/u);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('prune.ts keeps a worktree whose status git cannot read', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  try {
    const dir = repo(root, 'one', []);
    const tree = path.join(root, 'tree');
    git(dir, 'worktree', 'add', '-q', '-b', 'old', tree);
    writeFileSync(path.join(dir, '.git/worktrees/tree/index'), 'broken');
    const out = execFileSync('node', [PRUNE, '--branch', 'old'], { cwd: dir, encoding: 'utf8', env: gh.env });
    assert.match(out, /Skipped[\s\S]*old — worktree has uncommitted changes, or git cannot read it/u);
    assert.ok(existsSync(path.join(tree, 'a.txt')));
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('terminalPrograms leaves out this session, idle shells and programs with no terminal', () => {
  const ps = [
    '   10     1 ttys000  -fish',
    '   20    10 ttys000  claude',
    '   21    20 ttys000  caffeinate',
    '   30    20 ttys000  /bin/zsh',
    '   31    30 ttys000  node',
    '   40     1 ttys001  /opt/bin/claude --resume',
    '   41    40 ttys001  /bin/zsh',
    '   50     1 ??       /Applications/Some Editor.app/Helper',
    '   60     1 ?        server',
  ].join('\n');
  const lsof = [10, 20, 21, 30, 31, 40, 41, 50, 60].map((pid) => `p${pid}\nfcwd\nn/w/tree`).join('\n');
  assert.deepEqual(terminalPrograms(lsof, ps, 31), [{ command: 'claude', cwd: '/w/tree', pid: 40 }]);
});

test('programsIn takes a folder and what is under it, but no sibling with the same start', () => {
  const programs = ['/w/a', '/w/a/src', '/w/ab', '/w'].map((cwd, pid) => ({ command: 'x', cwd, pid }));
  assert.deepEqual(
    programsIn('/w/a', programs).map(({ cwd }) => cwd),
    ['/w/a', '/w/a/src'],
  );
});

test('prune.ts keeps a worktree another program works in, and names the program, even with --force-dirty', () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'prune-')));
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  const bin = path.join(root, 'bin');
  function fake(name: string, out: string): void {
    writeFileSync(path.join(bin, name), `#!/bin/sh\ncat <<'EOF'\n${out}\nEOF\n`);
    chmodSync(path.join(bin, name), 0o755);
  }
  try {
    const dir = repo(root, 'one', []);
    const [used, idle] = ['used', 'idle'].map((name) => path.join(root, name));
    git(dir, 'worktree', 'add', '-q', '-b', 'used', used);
    git(dir, 'worktree', 'add', '-q', '-b', 'idle', idle);
    mkdirSync(bin);
    fake('lsof', `p4242\nfcwd\nn${used}/src`);
    fake('ps', '4242 1 ttys009 claude');
    const out = execFileSync('node', [PRUNE, '--repo', '--apply', '--force-dirty'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...gh.env, PATH: `${bin}:${gh.env.PATH}` },
    });
    assert.match(out, /used — claude \(pid 4242\) in /u);
    assert.ok(existsSync(used));
    assert.ok(!existsSync(idle));
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('prune.ts says the default branch it switched to is up to date, and ends on what it deleted', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([{ code: 1, match: ['auth', 'status'] }]);
  try {
    const dir = repo(root, 'one', ['feature']);
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'later');
    git(dir, 'push', '-q', 'origin', 'main', 'feature');
    git(dir, 'reset', '-q', '--hard', 'HEAD~1');
    git(dir, 'switch', '-q', 'feature');
    const out = execFileSync('node', [PRUNE], { cwd: dir, encoding: 'utf8', env: gh.env });
    assert.equal(git(dir, 'rev-parse', 'main'), git(dir, 'rev-parse', 'origin/main'));
    assert.match(out, /switched to main, which has every commit on origin\/main/u);
    assert.doesNotMatch(out, /behind/u);
    assert.match(out, /deleted branch: feature\n$/u);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});

test('prune.ts --branch says when there is no such local branch', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'prune-'));
  const gh = fakeGh([
    { match: ['auth', 'status'] },
    {
      match: ['pr', 'view'],
      stdout: JSON.stringify({ baseRefName: 'main', headRefOid: 'x', number: 1, state: 'MERGED' }),
    },
  ]);
  try {
    const dir = repo(root, 'one', []);
    const { status, stderr } = spawnSync('node', [PRUNE, '--branch', 'gone'], {
      cwd: dir,
      encoding: 'utf8',
      env: gh.env,
    });
    assert.equal(status, 1);
    assert.match(stderr, /no local branch 'gone'/u);
  } finally {
    gh.cleanup();
    rmSync(root, { force: true, recursive: true });
  }
});
