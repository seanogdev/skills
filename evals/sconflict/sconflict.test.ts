/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  commitsByPath,
  conflictKind,
  generatedPaths,
  isLockfile,
  parseArgs,
  parseMarkers,
  parseStatus,
  pickBase,
  reviewPlan,
  sideRefs,
  suggestStrategy,
  worktreeOf,
} from '../../skills/sconflict/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';
import gitIn from '../_shared/git.ts';

const STATE = new URL('../../skills/sconflict/scripts/state.ts', import.meta.url).pathname;

test('sideRefs names the branch side and the incoming side of each operation', () => {
  assert.deepEqual(sideRefs('merge'), { branch: 'HEAD', other: 'MERGE_HEAD' });
  assert.deepEqual(sideRefs('rebase'), { branch: 'REBASE_HEAD', other: 'HEAD' });
  assert.deepEqual(sideRefs('cherry-pick'), { branch: 'HEAD', other: 'CHERRY_PICK_HEAD' });
});

test('conflictKind swaps us and them during a rebase', () => {
  assert.equal(conflictKind('UU', 'merge'), 'both-modified');
  assert.equal(conflictKind('DU', 'merge'), 'deleted-on-branch');
  assert.equal(conflictKind('DU', 'rebase'), 'deleted-on-other');
  assert.equal(conflictKind('UD', 'merge'), 'deleted-on-other');
  assert.equal(conflictKind('UD', 'rebase'), 'deleted-on-branch');
  assert.equal(conflictKind('AU', 'cherry-pick'), 'added-on-branch');
  assert.equal(conflictKind('M ', 'merge'), undefined);
});

test('parseStatus skips the source path of a rename', () => {
  assert.deepEqual(parseStatus('UU a.ts\0R  new.ts\0old.ts\0 M b.ts\0'), [
    { path: 'a.ts', xy: 'UU' },
    { path: 'new.ts', xy: 'R ' },
    { path: 'b.ts', xy: ' M' },
  ]);
});

test('isLockfile matches lockfiles in any folder', () => {
  assert.ok(isLockfile('pnpm-lock.yaml'));
  assert.ok(isLockfile('apps/web/package-lock.json'));
  assert.ok(!isLockfile('src/lock.ts'));
});

test('parseMarkers keeps file and line', () => {
  assert.deepEqual(parseMarkers('a.ts:3:<<<<<<< HEAD\nb.md:10:=======\n'), ['a.ts:3', 'b.md:10']);
  assert.deepEqual(parseMarkers(''), []);
});

test('suggestStrategy rebases only a branch kept linear with force pushes', () => {
  assert.equal(suggestStrategy(0, 2), 'rebase');
  assert.equal(suggestStrategy(1, 2), 'merge');
  assert.equal(suggestStrategy(0, 0), 'merge');
  assert.equal(suggestStrategy(0), 'merge');
});

test('pickBase prefers the argument, then the PR, then the remote default', () => {
  assert.deepEqual(pickBase('origin/dev', 'main', 'refs/remotes/origin/main'), { base: 'dev', from: 'argument' });
  assert.deepEqual(pickBase(undefined, 'release', 'refs/remotes/origin/main'), { base: 'release', from: 'pr' });
  assert.deepEqual(pickBase(undefined, undefined, 'refs/remotes/origin/main'), { base: 'main', from: 'default' });
  assert.deepEqual(pickBase(), {});
});

test('parseArgs reads a target, a base and --since', () => {
  assert.deepEqual(parseArgs(['12', 'main', '--since', 'abc']), { base: 'main', since: 'abc', target: '12' });
  assert.deepEqual(parseArgs([]), { base: undefined, target: undefined });
  assert.throws(() => parseArgs(['a', 'b', 'c']));
  assert.throws(() => parseArgs(['--since']));
  assert.deepEqual(parseArgs(['--history', 'feat', '--wait-mergeable']), {
    base: undefined,
    history: true,
    target: 'feat',
    waitMergeable: true,
  });
  assert.throws(() => parseArgs(['--nope']));
});

test('generatedPaths reads the files check-attr marks as generated', () => {
  const out =
    'a.ts\0linguist-generated\0unspecified\0gen/b.ts\0linguist-generated\0set\0c.ts\0linguist-generated\0true\0';
  assert.deepEqual([...generatedPaths(out)], ['gen/b.ts', 'c.ts']);
  assert.deepEqual([...generatedPaths('')], []);
});

test('worktreeOf finds the checkout of a branch', () => {
  const list =
    'worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /wt/feat\nHEAD def\nbranch refs/heads/feat\n';
  assert.equal(worktreeOf(list, 'feat'), '/wt/feat');
  assert.equal(worktreeOf(list, 'feature'), undefined);
});

test('reviewPlan picks remerge-diff after a merge and range-diff after a rebase', () => {
  assert.deepEqual(reviewPlan('old', true, 'm1'), {
    commands: ['git show --remerge-diff m1', 'git log -p m1..HEAD'],
    push: 'git push',
    update: 'merge',
  });
  assert.deepEqual(reviewPlan('old', false), {
    commands: ['git range-diff old...HEAD'],
    push: 'git push --force-with-lease --force-if-includes',
    update: 'rebase',
  });
  assert.equal(reviewPlan('old', true).update, 'none');
});

function repo(): { dir: string; git: (...args: string[]) => string; write: (file: string, content: string) => void } {
  const dir = mkdtempSync(path.join(tmpdir(), 'sconflict-'));
  function git(...args: string[]) {
    return gitIn(dir, ...args);
  }
  function write(file: string, content: string) {
    writeFileSync(path.join(dir, file), content);
  }
  git('init', '-q', '-b', 'main');
  write('a.txt', 'one\n');
  write('gone.txt', 'x\n');
  git('add', '.');
  git('commit', '-qm', 'start');
  git('switch', '-qc', 'feature');
  write('a.txt', 'branch\n');
  git('rm', '-q', 'gone.txt');
  git('commit', '-qam', 'branch change');
  git('switch', '-q', 'main');
  write('a.txt', 'base\n');
  write('gone.txt', 'y\n');
  git('commit', '-qam', 'base change');
  git('switch', '-q', 'feature');
  return { dir, git, write };
}

function state(dir: string, ...args: string[]) {
  const out = execFileSync('node', [STATE, ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out) as {
    branch: string;
    dirty: string[];
    conflicts: { path: string; kind: string; generated: boolean; branchCommits: string[]; otherCommits: string[] }[];
    done: boolean;
    head: string;
    markers: string[];
    mergeBase: string | null;
    operation: string | null;
    history: { mergesFromBase: number; suggested: string } | null;
    review: { update: string; push: string } | null;
    sides: { branch: string; other: string } | null;
  };
}

test('state.ts reads a merge conflict from the branch side', () => {
  const { dir, git } = repo();
  try {
    const old = git('rev-parse', 'HEAD');
    assert.throws(() => git('merge', 'main'));
    const s = state(dir, 'feature', 'main');
    assert.equal(s.operation, 'merge');
    assert.equal(s.branch, 'feature');
    assert.equal(s.done, false);
    assert.deepEqual(
      s.conflicts.map((conflict) => `${conflict.path}:${conflict.kind}`),
      ['a.txt:both-modified', 'gone.txt:deleted-on-branch'],
    );
    assert.match(s.conflicts[0].branchCommits[0], /branch change/u);
    assert.match(s.conflicts[0].otherCommits[0], /base change/u);
    assert.ok(s.markers.includes('a.txt:1'));
    assert.equal(s.history, null);

    git('rm', '-q', 'gone.txt');
    writeFileSync(path.join(dir, 'a.txt'), 'both\n');
    git('add', 'a.txt');
    git('commit', '-q', '--no-edit');
    const after = state(dir, 'feature', 'main', '--since', old);
    assert.equal(after.done, true);
    assert.equal(after.operation, null);
    assert.equal(after.review?.update, 'merge');
    assert.equal(after.review?.push, 'git push');
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts marks generated files and reads history only when asked', () => {
  const { dir, git, write } = repo();
  try {
    write('.gitattributes', 'a.txt linguist-generated\n');
    git('add', '.gitattributes');
    git('commit', '-qm', 'attributes');
    assert.throws(() => git('merge', 'main'));
    const s = state(dir, '--history');
    assert.deepEqual(
      s.conflicts.map((conflict) => `${conflict.path}:${conflict.generated}`),
      ['a.txt:true', 'gone.txt:false'],
    );
    assert.equal(s.history?.suggested, 'merge');
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts names the sides the other way round during a rebase', () => {
  const { dir, git } = repo();
  try {
    assert.throws(() => git('rebase', 'main'));
    const s = state(dir);
    assert.equal(s.operation, 'rebase');
    assert.equal(s.branch, 'feature');
    assert.deepEqual(s.sides, { branch: 'REBASE_HEAD', other: 'HEAD' });
    assert.deepEqual(
      s.conflicts.map((conflict) => `${conflict.path}:${conflict.kind}`),
      ['a.txt:both-modified', 'gone.txt:deleted-on-branch'],
    );
    assert.match(s.conflicts[0].branchCommits[0], /branch change/u);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts lists only the picked commit during a cherry-pick', () => {
  const { dir, git, write } = repo();
  try {
    git('switch', '-q', 'main');
    write('a.txt', 'base again\n');
    git('commit', '-qam', 'picked change');
    git('switch', '-q', 'feature');
    assert.throws(() => git('cherry-pick', 'main'));
    const s = state(dir, 'feature', 'main');
    assert.equal(s.operation, 'cherry-pick');
    assert.equal(s.mergeBase, git('rev-parse', 'main^'));
    assert.deepEqual(
      s.conflicts[0].otherCommits.map((commit) => commit.replace(/^\S+ /u, '')),
      ['picked change'],
    );
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts reports the old branch head at every stop of a rebase', () => {
  for (const backend of ['--merge', '--apply']) {
    const { dir, git, write } = repo();
    try {
      write('a.txt', 'branch again\n');
      git('commit', '-qam', 'second branch change');
      const old = git('rev-parse', 'HEAD');
      assert.throws(() => git('rebase', backend, 'main'));
      assert.equal(state(dir).head, old, `${backend}, first stop`);
      write('a.txt', 'both\n');
      git('add', '-A');
      assert.throws(() => git('-c', 'core.editor=true', 'rebase', '--continue'));
      assert.equal(state(dir).operation, 'rebase');
      assert.equal(state(dir).head, old, `${backend}, second stop`);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  }
});

test('state.ts reports markers only in files that differ from the base', () => {
  const { dir, git, write } = repo();
  try {
    git('switch', '-q', 'main');
    write('README.md', 'Title\n=======\n');
    git('add', 'README.md');
    git('commit', '-qm', 'readme');
    git('switch', '-q', 'feature');
    assert.throws(() => git('merge', 'main'));
    assert.deepEqual(state(dir, 'feature', 'main').markers, ['a.txt:1', 'a.txt:3', 'a.txt:5']);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts finds a marker in a file whose name is not ASCII', () => {
  const { dir, git, write } = repo();
  try {
    write('café.md', '<<<<<<< a\nx\n=======\ny\n>>>>>>> b\n');
    git('add', '.');
    git('commit', '-qm', 'marker');
    const s = state(dir, 'feature', 'main');
    assert.deepEqual(s.markers, ['café.md:1', 'café.md:3', 'café.md:5']);
    assert.equal(s.done, false);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts names the first changed file whole when it is not staged', () => {
  const { dir, write } = repo();
  try {
    write('a.txt', 'edited\n');
    assert.deepEqual(state(dir, 'feature', 'main').dirty, [' M a.txt']);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('commitsByPath files each commit under every path it touched, newest first', () => {
  const log = '\0b2 second\n\na.txt\nb.txt\n\0a1 first\n\na.txt\n';
  assert.deepEqual(
    commitsByPath(log),
    new Map([
      ['a.txt', ['b2 second', 'a1 first']],
      ['b.txt', ['b2 second']],
    ]),
  );
});

// Each git command state.ts runs, by name, from git's own trace.
function gitCommands(dir: string, ...args: string[]): string[] {
  const trace = path.join(dir, '.git', 'trace.json');
  execFileSync('node', [STATE, ...args], {
    cwd: dir,
    env: { ...process.env, GIT_TRACE2_EVENT: trace },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return readFileSync(trace, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { event: string; name?: string })
    .flatMap((event) => (event.event === 'cmd_name' && event.name ? [event.name] : []));
}

test('state.ts reads every conflicted file with one log per side', () => {
  const { dir, git, write } = repo();
  try {
    const files = ['c1', 'c2', 'c3', 'c4'].map((name) => `${name}.txt`);
    for (const side of ['main', 'feature']) {
      git('switch', '-q', side);
      for (const file of files) write(file, `${side}\n`);
      git('add', '.');
      git('commit', '-qm', `${side} files`);
    }
    assert.throws(() => git('merge', 'main'));
    const logs = gitCommands(dir, 'feature', 'main').filter((name) => name === 'log');
    assert.ok(logs.length <= 2, `${logs.length} git log calls`);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts reads git status once during a conflict', () => {
  const { dir, git } = repo();
  try {
    assert.throws(() => git('merge', 'main'));
    assert.equal(gitCommands(dir, 'feature', 'main').filter((name) => name === 'status').length, 1);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts reads the checkout while gh looks the PR up', () => {
  const { dir, git } = repo();
  const gh = fakeGh([{ code: 1, delayMs: 1500, match: ['pr', 'view'] }]);
  try {
    assert.throws(() => git('merge', 'main'));
    const trace = path.join(dir, '.git', 'trace.json');
    execFileSync('node', [STATE, 'feature', 'main'], {
      cwd: dir,
      env: { ...gh.env, GIT_TRACE2_EVENT: trace },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const status = readFileSync(trace, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { event: string; name?: string; time: string })
      .find((event) => event.event === 'cmd_name' && event.name === 'status');
    const [view] = gh.calls();
    assert.ok(status && Date.parse(status.time) < view.end, 'git status waited for gh pr view');
  } finally {
    gh.cleanup();
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts --history counts force-pushes in one GitHub call', () => {
  const { dir } = repo();
  const pr = {
    baseRefName: 'main',
    headRefName: 'feature',
    mergeable: 'MERGEABLE',
    number: 1,
    state: 'OPEN',
    url: 'https://github.com/o/r/pull/1',
  };
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: JSON.stringify(pr) },
    { match: ['graphql', 'number=1'], stdout: '3' },
  ]);
  try {
    const out = JSON.parse(
      execFileSync('node', [STATE, '#1', '--history'], { cwd: dir, encoding: 'utf8', env: gh.env }),
    ) as { history: { forcePushes: number } };
    assert.equal(out.history.forcePushes, 3);
    assert.equal(gh.calls().filter((call) => call.args[0] === 'api').length, 1);
  } finally {
    gh.cleanup();
    rmSync(dir, { force: true, recursive: true });
  }
});

test('state.ts tells a failed gh call from a branch with no PR', () => {
  const { dir } = repo();
  function prFields(stderr: string) {
    const gh = fakeGh([{ code: 1, match: ['pr', 'view'], stderr }]);
    try {
      const out = JSON.parse(
        execFileSync('node', [STATE, 'feature', 'main'], {
          cwd: dir,
          encoding: 'utf8',
          env: gh.env,
          stdio: ['ignore', 'pipe', 'pipe'],
        }),
      ) as { pr: unknown; prError: string | null };
      return { pr: out.pr, prError: out.prError };
    } finally {
      gh.cleanup();
    }
  }
  try {
    assert.deepEqual(prFields('HTTP 401: Bad credentials'), { pr: null, prError: 'HTTP 401: Bad credentials' });
    assert.deepEqual(prFields('no pull requests found for branch "feature"'), { pr: null, prError: null });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

// A gh that answers CONFLICTING to its first call and MERGEABLE to the rest.
const STALE_GH = `#!/bin/sh
dir=$(dirname "$0")
state=MERGEABLE
[ -e "$dir/called" ] || state=CONFLICTING
touch "$dir/called"
echo '{"number":1,"url":"https://github.com/o/r/pull/1","state":"OPEN","headRefName":"feature","baseRefName":"main","mergeable":"'$state'"}'
`;

test('state.ts --wait-mergeable waits out CONFLICTING only when the branch already has the base', () => {
  const { dir, git } = repo();
  function mergeable() {
    const bin = mkdtempSync(path.join(tmpdir(), 'stale-gh-'));
    try {
      writeFileSync(path.join(bin, 'gh'), STALE_GH, { mode: 0o755 });
      const out = execFileSync('node', [STATE, 'feature', '--wait-mergeable'], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}` },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return (JSON.parse(out) as { pr: { mergeable: string } }).pr.mergeable;
    } finally {
      rmSync(bin, { force: true, recursive: true });
    }
  }
  try {
    git('remote', 'add', 'origin', dir);
    assert.equal(mergeable(), 'CONFLICTING');
    git('merge', '-q', '-s', 'ours', '--no-edit', 'main');
    assert.equal(mergeable(), 'MERGEABLE');
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
