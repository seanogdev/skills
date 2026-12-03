/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { holdReason, parsePrUrl, parseStatus, pickBase, step, toSnapshot } from '../skills/ship/scripts/lib.ts';
import type { GqlPr, Snapshot } from '../skills/ship/scripts/lib.ts';

function pr(over: Partial<GqlPr> = {}): GqlPr {
  return {
    comments: { totalCount: 1 },
    commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [] } } } }] },
    headRefOid: 'abc',
    mergeable: 'MERGEABLE',
    reviewThreads: { nodes: [{ comments: { totalCount: 3 } }, { comments: { totalCount: 4 } }] },
    reviews: { totalCount: 2 },
    state: 'OPEN',
    ...over,
  };
}

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return {
    comments: 10,
    failingChecks: '',
    head: 'abc',
    mergeable: 'MERGEABLE',
    state: 'OPEN',
    ...over,
  };
}

test('parsePrUrl reads owner, repo and number', () => {
  assert.deepEqual(parsePrUrl('https://github.com/o/r/pull/12'), { number: 12, owner: 'o', repo: 'r' });
  assert.deepEqual(parsePrUrl('https://github.com/o/r/pull/12/files'), { number: 12, owner: 'o', repo: 'r' });
  assert.equal(parsePrUrl('https://github.com/o/r/issues/12'), undefined);
  assert.equal(parsePrUrl('12'), undefined);
});

test('toSnapshot counts comments, reviews and thread comments', () => {
  assert.equal(toSnapshot(pr()).comments, 10);
});

test('toSnapshot lists failing check runs and statuses once, sorted', () => {
  const contexts = [
    { conclusion: 'FAILURE', name: 'test' },
    { conclusion: 'SUCCESS', name: 'lint' },
    { conclusion: null, name: 'build' },
    { conclusion: 'TIMED_OUT', name: 'test' },
    { context: 'deploy', state: 'ERROR' },
    { context: 'coverage', state: 'PENDING' },
  ];
  const got = toSnapshot(
    pr({ commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: contexts } } } }] } }),
  );
  assert.equal(got.failingChecks, 'deploy,test');
});

test('toSnapshot handles a head with no checks', () => {
  assert.equal(toSnapshot(pr({ commits: { nodes: [{ commit: { statusCheckRollup: null } }] } })).failingChecks, '');
  assert.equal(toSnapshot(pr({ commits: { nodes: [] } })).failingChecks, '');
});

test('step exits on merged or closed, even before a baseline', () => {
  assert.deepEqual(step(undefined, snap({ state: 'MERGED' })), { exit: 'merged' });
  assert.deepEqual(step(snap(), snap({ state: 'CLOSED' })), { exit: 'closed' });
});

test('step takes the first snapshot as the baseline', () => {
  assert.deepEqual(step(undefined, snap()), { baseline: snap() });
});

test('step stays quiet while nothing changes', () => {
  assert.deepEqual(step(snap(), snap()), { baseline: snap() });
});

test('step names every field that changed', () => {
  assert.deepEqual(step(snap(), snap({ failingChecks: 'test', head: 'def' })), {
    exit: "changed: failingChecks: '' -> 'test'\nchanged: head: 'abc' -> 'def'",
  });
});

test('step ignores an unknown mergeable state', () => {
  assert.deepEqual(step(snap({ mergeable: 'CONFLICTING' }), snap({ mergeable: 'UNKNOWN' })), {
    baseline: snap({ mergeable: 'CONFLICTING' }),
  });
});

test('step settles an unknown baseline as mergeable without a wake-up', () => {
  assert.deepEqual(step(snap({ mergeable: 'UNKNOWN' }), snap()), { baseline: snap() });
});

test('step wakes when an unknown baseline turns out conflicting', () => {
  assert.deepEqual(step(snap({ mergeable: 'UNKNOWN' }), snap({ mergeable: 'CONFLICTING' })), {
    exit: "changed: mergeable: 'UNKNOWN' -> 'CONFLICTING'",
  });
});

test('pickBase prefers the argument, then the PR base, then origin/HEAD', () => {
  assert.equal(pickBase('origin/develop', 'main', 'origin/main'), 'develop');
  assert.equal(pickBase(undefined, 'release', 'origin/main'), 'release');
  assert.equal(pickBase('', undefined, 'origin/main'), 'main');
  assert.equal(pickBase(undefined, undefined, 'refs/remotes/origin/trunk'), 'trunk');
  assert.equal(pickBase(), undefined);
});

test('parseStatus reads porcelain -z output, renames included', () => {
  const out = ' M src/a.ts\0R  new.ts\0old.ts\0?? .env\0A  .github/workflows/ci.yml\0';
  assert.deepEqual(parseStatus(out), [
    { path: 'src/a.ts', status: ' M' },
    { path: 'new.ts', status: 'R ' },
    { hold: 'secret', path: '.env', status: '??' },
    { hold: 'rules', path: '.github/workflows/ci.yml', status: 'A ' },
  ]);
  assert.deepEqual(parseStatus(''), []);
});

test('holdReason flags secrets and files that set rules', () => {
  for (const p of [
    '.env',
    '.env.local',
    'app/.env.production',
    'certs/server.key',
    'id_ed25519',
    'credentials.json',
    '.npmrc',
  ])
    assert.equal(holdReason(p), 'secret', p);
  for (const p of [
    '.github/CODEOWNERS',
    'AGENTS.md',
    'pkg/CLAUDE.md',
    '.claude/settings.json',
    '.mcp.json',
    '.husky/pre-commit',
    'lefthook.yml',
  ])
    assert.equal(holdReason(p), 'rules', p);
  for (const p of ['.env.example', 'src/env.ts', 'docs/agents.md', 'keys.ts', 'README.md'])
    assert.equal(holdReason(p), undefined, p);
});
