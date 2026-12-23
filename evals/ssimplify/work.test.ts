/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { allMine, baseCandidates, parseWorkArgs } from '../../skills/ssimplify/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';
import git from '../_shared/git.ts';

// ssimplify and sreview each carry their own copy, since each skill installs alone.
const SKILLS = ['ssimplify', 'sreview'];
function script(skill: string, name: string): string {
  return path.join(import.meta.dirname, `../../skills/${skill}/scripts/${name}`);
}

interface Work {
  base: string | null;
  branch: string | null;
  commits: string[];
  committed: string;
  mine: boolean;
  range: string | null;
  uncommitted: string | null;
  untracked: string[];
}

function sandbox() {
  const dir = mkdtempSync(path.join(tmpdir(), 'work-'));
  const repo = path.join(dir, 'repo');
  const out = path.join(dir, 'out');
  git(dir, 'init', '-q', '-b', 'main', 'repo');
  git(repo, 'config', 'user.email', 't@t');
  function commit(file: string, text: string): void {
    writeFileSync(path.join(repo, file), text);
    git(repo, 'add', file);
    git(repo, 'commit', '-qm', file);
  }
  commit('a.txt', 'a\n');
  return {
    commit,
    done(): void {
      rmSync(dir, { force: true, recursive: true });
    },
    out,
    repo,
    work(skill: string, args: string[] = [], env = process.env) {
      const run = spawnSync('node', [script(skill, 'work.ts'), out, ...args], { cwd: repo, encoding: 'utf8', env });
      assert.equal(run.status, 0, run.stderr);
      return JSON.parse(run.stdout) as Work;
    },
  };
}

test('ssimplify and sreview carry the same work.ts and post.ts', () => {
  for (const name of ['work.ts', 'post.ts']) {
    assert.equal(readFileSync(script('ssimplify', name), 'utf8'), readFileSync(script('sreview', name), 'utf8'), name);
  }
});

test('parseWorkArgs reads the directory, the target and the paths after --', () => {
  assert.deepEqual(parseWorkArgs(['/d']), { base: undefined, dir: '/d', paths: [], target: undefined });
  assert.deepEqual(parseWorkArgs(['/d', 'feature', '--base', 'parent', '--', 'src', 'lib']), {
    base: 'parent',
    dir: '/d',
    paths: ['src', 'lib'],
    target: 'feature',
  });
  assert.throws(() => parseWorkArgs([]), /usage/u);
  assert.throws(() => parseWorkArgs(['/d', '--x']), /unknown option/iu);
});

test('baseCandidates puts the remote default first and never offers the branch itself', () => {
  assert.deepEqual(baseCandidates('feature', 'origin/trunk'), [
    'origin/trunk',
    'main',
    'master',
    'origin/main',
    'origin/master',
  ]);
  assert.deepEqual(baseCandidates('main'), ['master', 'origin/main', 'origin/master']);
});

test("allMine holds when every commit email is the user's, or there are no commits", () => {
  assert.equal(allMine([]), true);
  assert.equal(allMine(['Me@x', 'me@x'], 'me@x'), true);
  assert.equal(allMine(['me@x', 'them@x'], 'me@x'), false);
  assert.equal(allMine(['me@x']), false);
});

for (const skill of SKILLS) {
  test(`${skill} work.ts collects the branch against main with its uncommitted and untracked work`, () => {
    const s = sandbox();
    try {
      git(s.repo, 'checkout', '-qb', 'feature');
      s.commit('b.txt', 'b\n');
      writeFileSync(path.join(s.repo, 'a.txt'), 'changed\n');
      writeFileSync(path.join(s.repo, 'scratch.js'), '');
      const out = s.work(skill);
      assert.equal(out.base, 'main');
      assert.equal(out.range, 'main...HEAD');
      assert.equal(out.mine, true);
      assert.equal(out.commits.length, 1);
      assert.match(readFileSync(out.committed, 'utf8'), /\+b/u);
      assert.match(readFileSync(out.uncommitted!, 'utf8'), /\+changed/u);
      assert.deepEqual(out.untracked, ['scratch.js']);
    } finally {
      s.done();
    }
  });
}

test('work.ts prefers origin/HEAD, and leaves out uncommitted work for another branch', () => {
  const s = sandbox();
  try {
    git(s.repo, 'branch', 'trunk');
    git(s.repo, 'update-ref', 'refs/remotes/origin/trunk', 'trunk');
    git(s.repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
    git(s.repo, 'checkout', '-qb', 'feature');
    git(s.repo, '-c', 'user.email=them@x', 'commit', '-q', '--allow-empty', '-m', 'theirs');
    git(s.repo, 'checkout', '-q', 'main');
    writeFileSync(path.join(s.repo, 'scratch.js'), '');
    const out = s.work('sreview', ['feature']);
    assert.equal(out.base, 'origin/trunk');
    assert.equal(out.range, 'origin/trunk...feature');
    assert.equal(out.mine, false);
    assert.equal(out.uncommitted, null);
    assert.deepEqual(out.untracked, []);
  } finally {
    s.done();
  }
});

test('work.ts --base takes a stacked branch from its parent, narrowed to a path', () => {
  const s = sandbox();
  try {
    git(s.repo, 'checkout', '-qb', 'parent');
    s.commit('b.txt', 'parent work\n');
    git(s.repo, 'checkout', '-qb', 'child');
    s.commit('c.txt', 'child work\n');
    s.commit('d.txt', 'elsewhere\n');
    const out = s.work('ssimplify', ['--base', 'parent', '--', 'c.txt']);
    assert.equal(out.range, 'parent...HEAD');
    assert.deepEqual(
      out.commits.map((c) => c.split(' ')[1]),
      ['c.txt'],
    );
    const diff = readFileSync(out.committed, 'utf8');
    assert.match(diff, /child work/u);
    assert.doesNotMatch(diff, /parent work|elsewhere/u);
    const missing = spawnSync('node', [script('ssimplify', 'work.ts'), s.out, '--base', 'gone'], {
      cwd: s.repo,
      encoding: 'utf8',
    });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /'gone' for --base/u);
  } finally {
    s.done();
  }
});

test('work.ts falls back to the last commit when there is no base branch', () => {
  const s = sandbox();
  try {
    git(s.repo, 'branch', '-m', 'solo');
    s.commit('b.txt', 'b\n');
    const out = s.work('ssimplify');
    assert.equal(out.range, 'HEAD~1..HEAD');
    assert.deepEqual(
      out.commits.map((c) => c.split(' ')[1]),
      ['b.txt'],
    );
  } finally {
    s.done();
  }
});

test('work.ts reads a PR through gh and names its head for post.ts', () => {
  const s = sandbox();
  const gh = fakeGh([
    {
      match: ['pr', 'view'],
      stdout: JSON.stringify({
        baseRefName: 'main',
        headRefName: 'feature',
        headRefOid: 'abc',
        number: 7,
        url: 'https://github.com/o/r/pull/7',
      }),
    },
    { match: ['pr', 'diff'], stdout: 'diff --git a/x b/x' },
  ]);
  try {
    const out = s.work('ssimplify', ['7'], gh.env) as unknown as {
      repo: string;
      number: number;
      headOid: string;
      committed: string;
    };
    assert.deepEqual([out.repo, out.number, out.headOid], ['o/r', 7, 'abc']);
    assert.match(readFileSync(out.committed, 'utf8'), /diff --git/u);
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('work.ts makes the diff with git when GitHub refuses one for its size', () => {
  const s = sandbox();
  const base = git(s.repo, 'rev-parse', 'HEAD');
  git(s.repo, 'checkout', '-qb', 'feature');
  s.commit('b.txt', 'b\n');
  const head = git(s.repo, 'rev-parse', 'HEAD');
  git(s.repo, 'remote', 'add', 'origin', s.repo);
  const url = 'https://github.com/o/r/pull/7';
  const view = { baseRefName: 'main', baseRefOid: base, headRefName: 'feature', headRefOid: head, number: 7, url };
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: JSON.stringify(view) },
    { code: 1, match: ['pr', 'diff'], stderr: 'HTTP 406: the diff exceeded the maximum number of files (300)' },
  ]);
  try {
    assert.match(readFileSync(s.work('ssimplify', ['7'], gh.env).committed, 'utf8'), /^\+b$/mu);
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('work.ts lists untracked files of the whole repository from a folder in it', () => {
  const s = sandbox();
  try {
    writeFileSync(path.join(s.repo, 'scratch.js'), '');
    mkdirSync(path.join(s.repo, 'sub'));
    const run = spawnSync('node', [script('ssimplify', 'work.ts'), s.out], {
      cwd: path.join(s.repo, 'sub'),
      encoding: 'utf8',
    });
    assert.deepEqual((JSON.parse(run.stdout) as Work).untracked, ['../scratch.js']);
  } finally {
    s.done();
  }
});

test('post.ts comments by default, approves with --approve, and never approves commits it did not read', () => {
  const s = sandbox();
  const gh = fakeGh([
    { match: ['.head.sha'], stdout: 'abc' },
    { match: ['/files'], stdout: JSON.stringify({ filename: 'a.ts', patch: '@@ -1,1 +1,2 @@\n a\n+b' }) },
  ]);
  function post(headOid: string, ...flags: string[]) {
    const pr = path.join(s.out, 'work.json');
    writeFileSync(pr, JSON.stringify({ headOid, number: 7, repo: 'o/r' }));
    return spawnSync('node', [script('sreview', 'post.ts'), '--dry-run', ...flags, pr], {
      encoding: 'utf8',
      env: gh.env,
      input: JSON.stringify({ body: 'Good to go.', comments: [] }),
    });
  }
  try {
    mkdirSync(s.out);
    assert.equal((JSON.parse(post('abc').stdout) as { event: string }).event, 'COMMENT');
    assert.equal((JSON.parse(post('abc', '--approve').stdout) as { event: string }).event, 'APPROVE');
    const moved = post('old', '--approve');
    assert.equal(moved.status, 2);
    assert.match(moved.stderr, /nothing posted: the PR moved/u);
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('ssimplify post.ts moves a comment off the diff into the body of the review it would post', () => {
  const s = sandbox();
  const gh = fakeGh([
    { match: ['.head.sha'], stdout: 'abc' },
    { match: ['/files'], stdout: JSON.stringify({ filename: 'a.ts', patch: '@@ -1,1 +1,2 @@\n a\n+b' }) },
  ]);
  try {
    mkdirSync(s.out);
    const pr = path.join(s.out, 'work.json');
    writeFileSync(pr, JSON.stringify({ headOid: 'abc', number: 7, repo: 'o/r' }));
    const draft = {
      body: 'Two points.',
      comments: [
        { body: 'Inline.', line: 2, path: 'a.ts' },
        { body: 'Off the diff.', line: 9, path: 'a.ts' },
      ],
    };
    const run = spawnSync('node', [script('ssimplify', 'post.ts'), '--dry-run', pr], {
      encoding: 'utf8',
      env: gh.env,
      input: JSON.stringify(draft),
    });
    assert.equal(run.status, 0, run.stderr);
    const review = JSON.parse(run.stdout) as { body: string; comments: { line: number }[]; commit_id: string };
    assert.deepEqual(
      review.comments.map((c) => c.line),
      [2],
    );
    assert.match(review.body, /a\.ts:9/u);
    assert.equal(review.commit_id, 'abc');
  } finally {
    gh.cleanup();
    s.done();
  }
});
