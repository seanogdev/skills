/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { bodyProblems, fillArtifactLinks, ghOutput, localRefs, newestByName } from '../../skills/spr/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';
import type { Reply } from '../_shared/fake-gh.ts';

const GATHER = path.join(import.meta.dirname, '../../skills/spr/scripts/gather.ts');
const SEND = path.join(import.meta.dirname, '../../skills/spr/scripts/send.ts');

function gather(cwd: string, env: NodeJS.ProcessEnv) {
  const run = spawnSync('node', [GATHER, '1'], { cwd, encoding: 'utf8', env });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout) as { range: string; templates: unknown };
}

test('gather.ts prints the text of the PR template', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'spr-'));
  const gh = fakeGh([
    { match: ['extension', 'list'] },
    {
      match: ['pr', 'view'],
      stdout: JSON.stringify({ baseRefName: 'main', body: '', number: 1, title: 'T', url: 'u' }),
    },
  ]);
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir });
    mkdirSync(path.join(dir, '.github'));
    writeFileSync(path.join(dir, '.github/pull_request_template.md'), '## Why\n');
    assert.deepEqual(gather(dir, gh.env).templates, [{ path: '.github/pull_request_template.md', text: '## Why\n' }]);
  } finally {
    gh.cleanup();
    rmSync(dir, { force: true, recursive: true });
  }
});

test('gather.ts diffs a PR of another branch by its own head, and the current one by HEAD', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'spr-'));
  const pr = {
    baseRefName: 'main',
    body: '',
    headRefName: 'theirs',
    headRefOid: 'abc',
    number: 1,
    title: 'T',
    url: 'u',
  };
  const gh = fakeGh([{ match: ['extension', 'list'] }, { match: ['pr', 'view'], stdout: JSON.stringify(pr) }]);
  try {
    spawnSync('git', ['init', '-q', '-b', 'mine'], { cwd: dir });
    assert.equal(gather(dir, gh.env).range, 'main...abc');
    spawnSync('git', ['switch', '-qc', 'theirs'], { cwd: dir });
    assert.equal(gather(dir, gh.env).range, 'main...HEAD');
  } finally {
    gh.cleanup();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("gather.ts takes a fork's PR for the current branch only when its commits are checked out", () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'spr-'));
  const commit = ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x'];
  function rangeFor(headRefOid: string): string {
    const pr = { baseRefName: 'main', body: '', headRefName: 'main', headRefOid, isCrossRepository: true, number: 1 };
    const gh = fakeGh([{ match: ['extension', 'list'] }, { match: ['pr', 'view'], stdout: JSON.stringify(pr) }]);
    try {
      return gather(dir, gh.env).range;
    } finally {
      gh.cleanup();
    }
  }
  try {
    spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    spawnSync('git', commit, { cwd: dir });
    const pushed = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
    spawnSync('git', commit, { cwd: dir });
    assert.equal(rangeFor(pushed), 'main...HEAD');
    assert.equal(rangeFor('abc'), 'main...abc');
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('localRefs finds local links and image sources, not URLs, anchors or code', () => {
  const body = [
    '![Before](./before.png) <img src="shots/after.png"> [docs](https://x.y/z) [top](#top)',
    '`![example](./in-code.png)`',
    '```md',
    '![block](./in-block.png)',
    '```',
  ].join('\n');
  assert.deepEqual(localRefs(body), ['./before.png', 'shots/after.png']);
});

test('fillArtifactLinks puts in each artifact URL and names the ones it cannot find', () => {
  const links = new Map([['QA report', 'https://github.com/o/r/pull/1/artifacts/1']]);
  assert.deepEqual(fillArtifactLinks('[QA](artifact:QA report) and [perf](artifact:Perf)', links), {
    body: '[QA](https://github.com/o/r/pull/1/artifacts/1) and [perf](artifact:Perf)',
    missing: ['Perf'],
  });
});

test('newestByName keeps the newest artifact for each name', () => {
  const links = newestByName([
    { name: 'QA', updatedAt: '2026-12-02', url: 'new' },
    { name: 'QA', updatedAt: '2026-12-01', url: 'old' },
  ]);
  assert.equal(links.get('QA'), 'new');
});

test('bodyProblems flags a ./ path, gh output and an unfilled artifact link', () => {
  const body = 'Text ![shot](./a.png)\nhint: run gh event listen\n[r](artifact:QA)\n![up](https://x/y.png)';
  assert.equal(bodyProblems(body).length, 3);
  assert.deepEqual(ghOutput(body), ['hint: run gh event listen']);
  assert.equal(bodyProblems('![a](/tmp/a.png) [b](~/b.md) [c](file:///c.md)').length, 3);
  assert.deepEqual(bodyProblems('![up](https://x/y.png) and shots/a.png'), []);
});

function send(replies: Reply[], body: string, args: string[] = []) {
  const dir = mkdtempSync(path.join(tmpdir(), 'spr-'));
  const gh = fakeGh(replies);
  try {
    writeFileSync(path.join(dir, 'shot.png'), '');
    writeFileSync(path.join(dir, 'qa.md'), '![step](./shot.png)');
    writeFileSync(path.join(dir, 'body.md'), body);
    const run = spawnSync('node', [SEND, '1', '--body-file', path.join(dir, 'body.md'), ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: gh.env,
    });
    return { calls: gh.calls().map((call) => call.args), run };
  } finally {
    gh.cleanup();
    rmSync(dir, { force: true, recursive: true });
  }
}

const ARTIFACT_URL = 'https://github.com/o/r/pull/1/artifacts/3';

test('send.ts publishes the artifacts with their images, links them, and attaches the body images', () => {
  const { calls, run } = send(
    [
      { match: ['extension', 'list'], stdout: 'gh pr-artifact\tgithub/gh-pr-artifact\tv0.5.1' },
      { match: ['pr-artifact', 'publish'] },
      {
        match: ['pr-artifact', 'list'],
        stdout: JSON.stringify([{ name: 'QA report', updatedAt: '2026-12-01', url: ARTIFACT_URL }]),
      },
      { match: ['pr', 'edit'] },
      {
        match: ['pr', 'view'],
        stdout: JSON.stringify({ body: `![shot](https://u/1.png) [QA](${ARTIFACT_URL})`, url: 'u' }),
      },
    ],
    '![shot](./shot.png) [QA](artifact:QA report)',
    ['--artifact', 'qa.md#QA report'],
  );
  assert.equal(run.status, 0, run.stderr);
  const publish = calls.find((args) => args[1] === 'publish')!;
  assert.ok(publish.some((arg) => arg.endsWith('/shot.png')));
  const edit = calls.find((args) => args[1] === 'edit')!;
  assert.ok(edit.some((arg) => arg.endsWith('/shot.png')));
  assert.deepEqual(JSON.parse(run.stdout), { artifacts: { 'QA report': ARTIFACT_URL }, problems: [], url: 'u' });
});

test('send.ts links an artifact that is already on the PR without publishing it again', () => {
  const { calls, run } = send(
    [
      { match: ['extension', 'list'], stdout: 'gh pr-artifact\tgithub/gh-pr-artifact\tv0.5.1' },
      {
        match: ['pr-artifact', 'list'],
        stdout: JSON.stringify([{ name: 'QA report', updatedAt: '2026-12-01', url: ARTIFACT_URL }]),
      },
      { match: ['pr', 'edit'] },
      { match: ['pr', 'view'], stdout: JSON.stringify({ body: `[QA](${ARTIFACT_URL})`, url: 'u' }) },
    ],
    '[QA](artifact:QA report)',
  );
  assert.equal(run.status, 0, run.stderr);
  assert.ok(calls.every((args) => args[1] !== 'publish'));
});

test('send.ts fails when the body on GitHub still has a ./ path', () => {
  const { run } = send(
    [
      { match: ['pr', 'edit'] },
      { match: ['pr', 'view'], stdout: JSON.stringify({ body: '![shot](./shot.png)', url: 'u' }) },
    ],
    '![shot](./shot.png)',
  );
  assert.equal(run.status, 1);
  assert.match(run.stdout, /local path/u);
});

test('send.ts sends nothing when the body has a path to no file', () => {
  for (const ref of ['./gone.png', '/gone/shot.png', '~/shot.png', 'file:///shot.png']) {
    const { calls, run } = send([], `![shot](${ref})`, ['--artifact', 'qa.md#QA']);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /no file is there/u);
    assert.equal(calls.length, 0);
  }
});

test('send.ts refuses artifacts without gh pr-artifact, and a body with gh output', () => {
  const noExtension = send([{ match: ['extension', 'list'], stdout: '' }], 'Body', ['--artifact', 'qa.md#QA']);
  assert.equal(noExtension.run.status, 1);
  assert.match(noExtension.run.stderr, /not installed/u);
  const hint = send([], 'hint: something\nBody');
  assert.equal(hint.run.status, 1);
  assert.match(hint.run.stderr, /gh output/u);
  assert.equal(hint.calls.length, 0);
});
