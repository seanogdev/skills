/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  addReview,
  CI_START_MINUTES,
  decide,
  holdReason,
  instructionsPath,
  MAX_ROUNDS,
  NO_REVIEWS,
  PR_ROUNDS,
  isPrRef,
  parsePrUrl,
  parseReviewRecord,
  parseStatus,
  parseWorktrees,
  pickBase,
  REFERENCES,
  reviewRange,
  toPrFacts,
  unplacedAttachments,
  worktreePath,
} from '../../skills/sship/scripts/lib.ts';
import type { Facts, GqlPr, Phase, PrFacts } from '../../skills/sship/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';
import git from '../_shared/git.ts';

const SHIP = path.join(import.meta.dirname, '../../skills/sship/scripts/ship.ts');

const me = { login: 'me' };
const them = { login: 'them' };
const bot = { __typename: 'Bot', login: 'ci' };

function gql(overrides: Partial<GqlPr> = {}): GqlPr {
  return {
    comments: { nodes: [] },
    head: { nodes: [{ commit: { committedDate: '2026-12-01T00:00:00Z', statusCheckRollup: null } }] },
    headRefName: 'feature',
    headRefOid: 'abc',
    mergeable: 'MERGEABLE',
    reviewThreads: { nodes: [] },
    reviews: { nodes: [] },
    state: 'OPEN',
    ...overrides,
  };
}

const noCi = { runs: [] };

function prFacts(overrides: Partial<PrFacts> = {}): PrFacts {
  return {
    conflicting: false,
    deadline: 2_000_000_000,
    failing: [],
    head: 'abc',
    pending: [],
    startBy: 0,
    state: 'OPEN',
    unanswered: 0,
    unresolved: [],
    ...overrides,
  };
}

function facts(overrides: Partial<Facts> = {}): Facts {
  return {
    ahead: 2,
    aheadOfRemote: 0,
    baseMerged: false,
    behindRemote: 0,
    diffId: 'd1',
    mine: true,
    now: 1_900_000_000,
    onBase: false,
    pr: prFacts(),
    review: { lastReviewedCommit: 'abc', pending: null, qa: 'abc', reviewed: ['d1'], rounds: 0 },
    unheld: 0,
    ...overrides,
  };
}

test('parsePrUrl reads owner, repo and number', () => {
  assert.deepEqual(parsePrUrl('https://github.com/o/r/pull/12'), { number: 12, owner: 'o', repo: 'r' });
  assert.deepEqual(parsePrUrl('https://github.com/o/r/pull/12/files'), { number: 12, owner: 'o', repo: 'r' });
  assert.equal(parsePrUrl('https://github.com/o/r/issues/12'), undefined);
  assert.equal(parsePrUrl('12'), undefined);
});

test('isPrRef knows a pull request number or URL from a branch name', () => {
  assert.equal(isPrRef('12'), true);
  assert.equal(isPrRef('#12'), true);
  assert.equal(isPrRef('https://github.com/o/r/pull/12'), true);
  assert.equal(isPrRef('main'), false);
  assert.equal(isPrRef('release-2'), false);
});

test('toPrFacts sorts checks into failing and pending, once each, without its own status', () => {
  const nodes = [
    { conclusion: 'FAILURE', name: 'test', status: 'COMPLETED' },
    { conclusion: 'SUCCESS', name: 'lint', status: 'COMPLETED' },
    { conclusion: null, name: 'build', status: 'IN_PROGRESS' },
    { conclusion: 'TIMED_OUT', name: 'test', status: 'COMPLETED' },
    { context: 'deploy', state: 'ERROR' },
    { context: 'coverage', state: 'PENDING' },
  ];
  const got = toPrFacts(
    gql({
      head: {
        nodes: [{ commit: { committedDate: '2026-12-01T00:00:00Z', statusCheckRollup: { contexts: { nodes } } } }],
      },
    }),
    'me',
    noCi,
  );
  assert.deepEqual(got.failing, ['deploy', 'test']);
  assert.deepEqual(got.pending, ['build', 'coverage']);
  assert.equal(got.startBy, 0);
});

test('toPrFacts counts a workflow run that has not completed as pending', () => {
  const runs = [
    { name: 'PR', status: 'queued' },
    { name: 'Preview', status: 'completed' },
    { name: 'Deploy', status: 'in_progress' },
  ];
  assert.deepEqual(toPrFacts(gql(), 'me', { runs }).pending, ['Deploy', 'PR']);
});

test('toPrFacts waits for checks to start after a push with no checks, or only skipped ones', () => {
  const pushedAt = Date.parse('2026-12-01T01:00:00Z') / 1000;
  const skipped = gql({
    head: {
      nodes: [
        {
          commit: {
            committedDate: '2026-12-01T00:00:00Z',
            statusCheckRollup: { contexts: { nodes: [{ conclusion: 'SKIPPED', name: 'Build', status: 'COMPLETED' }] } },
          },
        },
      ],
    },
  });
  assert.equal(toPrFacts(skipped, 'me', { pushedAt, runs: [] }).startBy, pushedAt + CI_START_MINUTES * 60);
  assert.equal(toPrFacts(gql(), 'me', noCi).startBy, Date.parse('2026-12-01T00:00:00Z') / 1000 + CI_START_MINUTES * 60);
});

test('toPrFacts sets the deadline three hours after the push, or the head commit when the push time is unknown', () => {
  assert.equal(toPrFacts(gql(), 'me', noCi).deadline, Date.parse('2026-12-01T03:00:00Z') / 1000);
  const pushedAt = Date.parse('2026-12-01T01:00:00Z') / 1000;
  assert.equal(toPrFacts(gql(), 'me', { pushedAt, runs: [] }).deadline, pushedAt + 3 * 3600);
});

const no = { viewerHasReacted: false };

test('toPrFacts counts feedback from people newer than my last reply, and threads that wait on me, bots included', () => {
  const got = toPrFacts(
    gql({
      comments: {
        nodes: [
          { author: them, createdAt: '2026-12-01T01:00:00Z', isMinimized: false, noted: no },
          { author: me, createdAt: '2026-12-01T02:00:00Z', isMinimized: false, noted: no },
          { author: them, createdAt: '2026-12-01T03:00:00Z', isMinimized: false, noted: no },
          { author: them, createdAt: '2026-12-01T04:00:00Z', isMinimized: true, noted: no },
          { author: bot, createdAt: '2026-12-01T04:00:00Z', isMinimized: false, noted: no },
        ],
      },
      reviewThreads: {
        nodes: [
          { comments: { nodes: [{ author: them, url: '' }] }, isResolved: false },
          { comments: { nodes: [{ author: me, url: '' }] }, isResolved: false },
          { comments: { nodes: [{ author: bot, url: '' }] }, isResolved: false },
          { comments: { nodes: [{ author: them, url: '' }] }, isResolved: true },
        ],
      },
      reviews: {
        nodes: [
          {
            author: them,
            body: '',
            isMinimized: false,
            noted: no,
            state: 'APPROVED',
            submittedAt: '2026-12-01T05:00:00Z',
          },
          {
            author: them,
            body: '',
            isMinimized: false,
            noted: no,
            state: 'CHANGES_REQUESTED',
            submittedAt: '2026-12-01T05:00:00Z',
          },
          {
            author: them,
            body: 'old',
            isMinimized: false,
            noted: no,
            state: 'COMMENTED',
            submittedAt: '2026-12-01T00:30:00Z',
          },
        ],
      },
    }),
    'me',
    noCi,
  );
  assert.equal(got.unanswered, 4);
});

test('toPrFacts counts no comment or review I noted, except one that requests changes', () => {
  const at = '2026-12-01T01:00:00Z';
  const noted = { viewerHasReacted: true };
  const review = { author: them, body: 'lgtm', isMinimized: false, noted, submittedAt: at };
  const got = toPrFacts(
    gql({
      comments: { nodes: [{ author: them, createdAt: at, isMinimized: false, noted }] },
      reviews: {
        nodes: [
          { ...review, state: 'APPROVED' },
          { ...review, state: 'CHANGES_REQUESTED' },
        ],
      },
    }),
    'me',
    noCi,
  );
  assert.equal(got.unanswered, 1);
});

test('addReview records a clean diff and resets the rounds, and counts a round with findings, each from its commit', () => {
  const once = addReview(NO_REVIEWS, { clean: false, diffId: 'd1', head: 'h1' });
  assert.deepEqual(once, { lastReviewedCommit: 'h1', pending: null, qa: null, reviewed: [], rounds: 1 });
  assert.deepEqual(addReview(once, { clean: true, diffId: 'd2', head: 'h2' }), {
    lastReviewedCommit: 'h2',
    pending: null,
    qa: null,
    reviewed: ['d2'],
    rounds: 0,
  });
});

test('parseReviewRecord falls back to no reviews on a bad file', () => {
  assert.deepEqual(parseReviewRecord('nope'), NO_REVIEWS);
  assert.deepEqual(parseReviewRecord({ pending: 4, qa: 1, reviewed: ['d1', 3], rounds: 'x' }), {
    lastReviewedCommit: null,
    pending: null,
    qa: null,
    reviewed: ['d1'],
    rounds: 0,
  });
});

test('decide asks for a QA decision once the checks pass, whatever the size, then ends ready once it is made', () => {
  const undecided = { review: { ...facts().review, qa: null } };
  assert.equal(decide(facts(undecided)).phase, 'qa');
  assert.equal(decide(facts()).phase, 'ready');
  assert.equal(decide(facts({ ...undecided, skipQa: true })).phase, 'ready');
  assert.equal(decide(facts({ ...undecided, pr: prFacts({ pending: ['ci'] }) })).phase, 'watch');
  assert.equal(decide(facts({ ...undecided, pr: null })).phase, 'publish');
});

test('decide ends when the pull request is merged or closed, or there is nothing to ship', () => {
  assert.equal(decide(facts({ pr: prFacts({ state: 'MERGED' }) })).phase, 'done');
  assert.equal(decide(facts({ ahead: 0, pr: null })).phase, 'stop');
});

test('decide takes local work to a pushed pull request first', () => {
  assert.equal(decide(facts({ onBase: true, pr: null })).phase, 'branch');
  assert.equal(decide(facts({ unheld: 1 })).phase, 'commit');
  assert.equal(decide(facts({ behindRemote: 1 })).phase, 'pull');
  assert.equal(decide(facts({ pr: null })).phase, 'publish');
  assert.equal(decide(facts({ aheadOfRemote: 1 })).phase, 'publish');
  assert.equal(decide(facts({ aheadOfRemote: null })).phase, 'publish');
});

test("decide reviews the diff before it opens a pull request or pushes to someone else's", () => {
  assert.equal(decide(facts({ diffId: 'd2', pr: null })).phase, 'review');
  assert.equal(decide(facts({ aheadOfRemote: 1, diffId: 'd2', mine: false })).phase, 'review');
  assert.equal(decide(facts({ diffId: 'd2', pr: null, review: { ...NO_REVIEWS, rounds: MAX_ROUNDS } })).phase, 'park');
});

test('decide skips the local review when asked', () => {
  assert.equal(decide(facts({ diffId: 'd2', pr: null, skipReview: true })).phase, 'publish');
  assert.equal(decide(facts({ diffId: 'd2', skipReview: true })).phase, 'ready');
});

test('decide parks after the number of review rounds it was given', () => {
  const review = { ...NO_REVIEWS, rounds: 1 };
  assert.equal(decide(facts({ diffId: 'd2', maxRounds: 1, pr: null, review })).phase, 'park');
  assert.equal(
    decide(facts({ diffId: 'd2', maxRounds: 5, pr: null, review: { ...NO_REVIEWS, rounds: 4 } })).phase,
    'review',
  );
});

test('decide ignores held files', () => {
  assert.equal(decide(facts({ unheld: 0 })).phase, 'ready');
});

test('decide ends ready when the review is clean, checks pass and nothing waits on a reply', () => {
  assert.deepEqual(decide(facts()), {
    exit: 0,
    phase: 'ready',
    reason: 'checks pass and every comment has a reply: the pull request waits on a person',
  });
});

test('decide waits for checks to start until the start window closes, then ends ready', () => {
  assert.equal(decide(facts({ now: 1000, pr: prFacts({ startBy: 1001 }) })).phase, 'watch');
  assert.equal(decide(facts({ now: 1001, pr: prFacts({ startBy: 1001 }) })).phase, 'ready');
  assert.equal(decide(facts({ now: 1000, pr: prFacts({ failing: ['test'], startBy: 1001 }) })).phase, 'address');
});

test('decide stops watching checks that still run at the deadline', () => {
  assert.equal(decide(facts({ now: 2_000_000_000, pr: prFacts({ pending: ['build'] }) })).phase, 'done');
});

test('decide still acts on a pull request past the deadline', () => {
  assert.equal(decide(facts({ now: 2_000_000_000, pr: prFacts({ failing: ['test'] }) })).phase, 'address');
  assert.equal(decide(facts({ now: 2_000_000_000 })).phase, 'ready');
});

function threadBy(isResolved: boolean, login: string, url: string) {
  return { comments: { nodes: [{ author: { __typename: 'User', login }, url }] }, isResolved };
}

test('toPrFacts lists the open threads whose last comment is mine', () => {
  const pr = gql({
    reviewThreads: {
      nodes: [threadBy(false, 'me', 'u1'), threadBy(true, 'me', 'u2'), threadBy(false, 'reviewer', 'u3')],
    },
  });
  const got = toPrFacts(pr, 'me', noCi);
  assert.deepEqual(got.unresolved, ['u1']);
  assert.equal(got.unanswered, 1);
});

test('decide names the threads with my reply last that are still open', () => {
  assert.deepEqual(decide(facts({ pr: prFacts({ unresolved: ['u1'] }) })), {
    exit: 0,
    phase: 'ready',
    reason: 'checks pass and every comment has a reply, but 1 thread(s) with your reply last are not resolved',
  });
});

test('decide fixes a conflict before it reviews', () => {
  assert.equal(decide(facts({ diffId: 'd2', pr: prFacts({ conflicting: true }) })).phase, 'address');
});

test('decide pushes a local merge that resolves the conflict, after a review when the pull request is not mine', () => {
  const resolved = { aheadOfRemote: 1, baseMerged: true, pr: prFacts({ conflicting: true }) };
  assert.equal(decide(facts(resolved)).phase, 'publish');
  assert.equal(decide(facts({ ...resolved, diffId: 'd2' })).phase, 'publish');
  assert.equal(decide(facts({ ...resolved, diffId: 'd2', mine: false })).phase, 'review');
});

test('decide fixes a conflict on a pushed head that contains the base', () => {
  assert.equal(decide(facts({ baseMerged: true, pr: prFacts({ conflicting: true }) })).phase, 'address');
});

test('decide pushes to my open pull request before it reviews, and reviews while the checks run', () => {
  const pending = prFacts({ pending: ['ci'] });
  assert.equal(decide(facts({ aheadOfRemote: 1, diffId: 'd2' })).phase, 'publish');
  assert.deepEqual(decide(facts({ diffId: 'd2', pr: pending })), {
    exit: 10,
    phase: 'review',
    reason: 'this diff has no clean local review',
  });
  assert.equal(decide(facts({ pr: pending })).phase, 'watch');
});

test('decide fixes failing checks and answers comments on my pull request before it reviews', () => {
  assert.equal(decide(facts({ diffId: 'd2', pr: prFacts({ failing: ['test'] }) })).phase, 'address');
  assert.equal(decide(facts({ diffId: 'd2', pr: prFacts({ unanswered: 1 }) })).phase, 'address');
});

test('decide does not end ready on my pull request before a local review', () => {
  assert.equal(decide(facts({ diffId: 'd2' })).phase, 'review');
  assert.equal(decide(facts({ diffId: 'd2', review: { ...NO_REVIEWS, qa: 'abc', rounds: 1 } })).phase, 'review');
});

test('decide ends ready after two rounds with findings on my pull request, and says the last fixes had no clean review', () => {
  assert.deepEqual(decide(facts({ diffId: 'd2', review: { ...NO_REVIEWS, qa: 'abc', rounds: PR_ROUNDS } })), {
    exit: 0,
    phase: 'ready',
    reason:
      'checks pass and every comment has a reply: the pull request waits on a person. The last fixes have no clean local review after 2 rounds',
  });
});

test("decide reviews unpushed commits to someone else's pull request before checks and comments", () => {
  const pr = prFacts({ failing: ['test'], unanswered: 2 });
  assert.equal(decide(facts({ aheadOfRemote: 1, diffId: 'd2', mine: false, pr })).phase, 'review');
});

test("decide pushes fixes to someone else's pull request after two local review rounds, instead of parking", () => {
  const unpushed = { aheadOfRemote: 1, diffId: 'd2', mine: false };
  assert.equal(decide(facts({ ...unpushed, review: { ...NO_REVIEWS, rounds: 1 } })).phase, 'review');
  assert.deepEqual(decide(facts({ ...unpushed, review: { ...NO_REVIEWS, rounds: PR_ROUNDS } })), {
    exit: 10,
    phase: 'publish',
    reason: '2 local review rounds on the fixes: push them',
  });
  assert.equal(decide(facts({ ...unpushed, maxRounds: 1, review: { ...NO_REVIEWS, rounds: 1 } })).phase, 'publish');
  assert.equal(decide(facts({ ...unpushed, pr: null, review: { ...NO_REVIEWS, rounds: PR_ROUNDS } })).phase, 'review');
});

test("decide leaves a diff on someone else's pull request to its checks and reviewers", () => {
  const theirs = { diffId: 'd2', mine: false };
  assert.equal(decide(facts({ ...theirs, pr: prFacts({ unanswered: 1 }) })).phase, 'address');
  assert.equal(decide(facts({ ...theirs, pr: prFacts({ pending: ['review'] }) })).phase, 'watch');
  assert.equal(decide(facts({ ...theirs, review: { ...NO_REVIEWS, qa: 'abc' } })).phase, 'ready');
});

test('decide parks after too many review rounds', () => {
  const parked = decide(facts({ diffId: 'd2', pr: null, review: { ...NO_REVIEWS, rounds: MAX_ROUNDS } }));
  assert.equal(parked.exit, 0);
  assert.equal(parked.phase, 'park');
});

test('decide skips review when the branch has no diff', () => {
  assert.equal(decide(facts({ diffId: '', review: { ...NO_REVIEWS, qa: 'abc' } })).phase, 'ready');
});

test('decide addresses failing checks and unanswered feedback, then waits', () => {
  assert.equal(decide(facts({ pr: prFacts({ failing: ['test'] }) })).phase, 'address');
  assert.equal(decide(facts({ pr: prFacts({ unanswered: 1 }) })).phase, 'address');
  assert.deepEqual(decide(facts({ pr: prFacts({ pending: ['build'] }) })), {
    exit: 20,
    phase: 'watch',
    reason: 'checks running: build',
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

function sh(...args: string[]): string {
  return git(process.cwd(), ...args);
}

function sandbox() {
  const dir = mkdtempSync(path.join(tmpdir(), 'ship-'));
  const home = process.cwd();
  function commit(file: string, text: string): string {
    writeFileSync(path.join(dir, file), text);
    sh('add', file);
    sh('commit', '-qm', file);
    return sh('rev-parse', 'HEAD');
  }
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(dir, 'origin.git')]);
  process.chdir(dir);
  sh('init', '-q', '-b', 'main');
  sh('remote', 'add', 'origin', path.join(dir, 'origin.git'));
  commit('a.txt', 'a\n');
  sh('push', '-q', 'origin', 'main');
  sh('checkout', '-qb', 'feature');
  return {
    commit,
    diff: (range: string): string => sh('diff', '--name-only', ...range.split(' ')),
    done: () => {
      process.chdir(home);
      rmSync(dir, { force: true, recursive: true });
    },
    sh,
  };
}

test('reviewRange covers the whole branch with no earlier review, or one that git cannot find', async () => {
  const s = sandbox();
  try {
    const head = s.commit('b.txt', 'b\n');
    assert.deepEqual(await reviewRange('main', null), { range: `origin/main...${head}`, since: null });
    assert.deepEqual(await reviewRange('main', 'f'.repeat(40)), { range: `origin/main...${head}`, since: null });
  } finally {
    s.done();
  }
});

test('reviewRange covers only the changes since the last review, without a merge of the base', async () => {
  const s = sandbox();
  try {
    const reviewed = s.commit('b.txt', 'b\n');
    s.sh('checkout', '-q', 'main');
    s.commit('base.txt', 'base\n');
    s.sh('push', '-q', 'origin', 'main');
    s.sh('checkout', '-q', 'feature');
    s.sh('merge', '-q', '--no-edit', 'origin/main');
    s.commit('c.txt', 'c\n');
    const { range, since } = await reviewRange('main', reviewed);
    assert.equal(since, reviewed);
    assert.equal(s.diff(range), 'c.txt');
  } finally {
    s.done();
  }
});

test('reviewRange shows the resolution of a conflict with the base', async () => {
  const s = sandbox();
  try {
    const reviewed = s.commit('a.txt', 'feature\n');
    s.sh('checkout', '-q', 'main');
    s.commit('a.txt', 'base\n');
    s.sh('push', '-q', 'origin', 'main');
    s.sh('checkout', '-q', 'feature');
    assert.throws(() => s.sh('merge', '-q', 'origin/main'));
    writeFileSync('a.txt', 'both\n');
    s.sh('commit', '-qam', 'merge');
    const { range } = await reviewRange('main', reviewed);
    assert.equal(s.diff(range), 'a.txt');
  } finally {
    s.done();
  }
});

test('reviewRange covers the whole branch again when nothing changed since a review', async () => {
  const s = sandbox();
  try {
    const head = s.commit('b.txt', 'b\n');
    assert.deepEqual(await reviewRange('main', head), { range: `origin/main...${head}`, since: null });
  } finally {
    s.done();
  }
});

test('ship.ts next reads the PR in four gh calls, and fetches the base when the branch is not on the remote', () => {
  const s = sandbox();
  const url = 'https://github.com/o/r/pull/1';
  const gh = fakeGh([
    {
      match: ['pr', 'view'],
      stdout: JSON.stringify({ author: me, baseRefName: 'main', number: 1, url }),
    },
    {
      match: ['graphql'],
      stdout: JSON.stringify({ data: { repository: { pullRequest: gql() }, viewer: me } }),
    },
    { match: ['actions/runs'], stdout: '[]' },
    { match: ['activity'], stdout: '' },
  ]);
  try {
    s.commit('b.txt', 'b\n');
    s.sh('checkout', '-q', 'main');
    const pushed = s.commit('base.txt', 'base\n');
    s.sh('push', '-q', 'origin', 'main');
    s.sh('update-ref', 'refs/remotes/origin/main', 'HEAD~1');
    s.sh('checkout', '-q', 'feature');
    const run = spawnSync('node', [SHIP, 'next'], {
      encoding: 'utf8',
      env: { ...gh.env, XDG_CACHE_HOME: path.join(process.cwd(), 'cache') },
    });
    const out = JSON.parse(run.stdout) as { pr: { mine: boolean; url: string } };
    assert.equal(out.pr.url, url);
    assert.equal(out.pr.mine, true);
    assert.equal(s.sh('rev-parse', 'origin/main'), pushed);
    const calls = gh.calls().map((c) => c.args.join(' '));
    assert.equal(calls.length, 4, calls.join('\n'));
    assert.ok(!calls.some((c) => c.startsWith('api user')));
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('ship.ts next sends an all-number owner and repo as strings, and acts on a thread among the newest 100', () => {
  const s = sandbox();
  const url = 'https://github.com/2048/360/pull/1';
  function reply(pr: GqlPr): string {
    return JSON.stringify({ data: { repository: { pullRequest: pr }, viewer: me } });
  }
  const waiting = { nodes: [threadBy(false, 'them', `${url}#discussion_r101`)] };
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: JSON.stringify({ author: me, baseRefName: 'main', number: 1, url }) },
    { match: ['reviewThreads(last:100)'], stdout: reply(gql({ reviewThreads: waiting })) },
    // Any other page of threads misses the newest one.
    { match: ['graphql'], stdout: reply(gql()) },
    { match: ['actions/runs'], stdout: '[]' },
    { match: ['activity'], stdout: '' },
  ]);
  try {
    writeFileSync('.git/info/exclude', 'origin.git\n');
    s.commit('b.txt', 'b\n');
    s.sh('push', '-q', 'origin', 'feature');
    const run = spawnSync('node', [SHIP, 'next'], {
      encoding: 'utf8',
      env: { ...gh.env, XDG_CACHE_HOME: path.join(tmpdir(), 'ship-no-cache') },
    });
    const out = JSON.parse(run.stdout) as { phase: string; pr: { unanswered: number } };
    assert.deepEqual([out.phase, out.pr.unanswered], ['address', 1]);
    // gh turns a -F value of digits into a number, which GitHub refuses for a String.
    const { args } = gh.calls().find((call) => call.args.includes('graphql'))!;
    assert.deepEqual(
      ['o=2048', 'r=360'].map((field) => args[args.indexOf(field) - 1]),
      ['-f', '-f'],
    );
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('decide asks for the branch back when HEAD is detached, and for a new branch on the base', () => {
  const local = { onBase: true, pr: null, unheld: 1 };
  assert.match(decide(facts({ ...local, detached: true })).reason, /^HEAD is detached/u);
  assert.equal(decide(facts({ ...local, detached: true })).phase, 'branch');
  assert.equal(decide(facts({ ...local, ahead: 0, detached: true, unheld: 0 })).phase, 'branch');
  assert.equal(decide(facts(local)).reason, 'the work is on the base branch');
});

test('ship.ts qa records the commit that QA was decided on, so next ends ready, and --again asks for it once more', () => {
  const s = sandbox();
  const url = 'https://github.com/o/r/pull/1';
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: JSON.stringify({ author: me, baseRefName: 'main', number: 1, url }) },
    { match: ['graphql'], stdout: JSON.stringify({ data: { repository: { pullRequest: gql() }, viewer: me } }) },
    { match: ['actions/runs'], stdout: '[]' },
    { match: ['activity'], stdout: '' },
  ]);
  const cache = mkdtempSync(path.join(tmpdir(), 'ship-cache-'));
  const env = { ...gh.env, XDG_CACHE_HOME: cache };
  try {
    writeFileSync('.git/info/exclude', 'origin.git\n');
    const head = s.commit('b.txt', 'b\n');
    s.sh('push', '-q', 'origin', 'feature');
    const run = spawnSync('node', [SHIP, 'qa'], { encoding: 'utf8', env });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), { head, url });
    const record = JSON.parse(readFileSync(path.join(cache, 'sship/o/r/1.json'), 'utf8')) as { qa: string };
    assert.equal(record.qa, head);
    const next = spawnSync('node', [SHIP, 'next', '--skip-local-review'], { encoding: 'utf8', env });
    assert.equal((JSON.parse(next.stdout) as { phase: string }).phase, 'ready', next.stderr);
    spawnSync('node', [SHIP, 'qa', '--again'], { env });
    const again = spawnSync('node', [SHIP, 'next', '--skip-local-review'], { encoding: 'utf8', env });
    assert.equal((JSON.parse(again.stdout) as { phase: string }).phase, 'qa', again.stderr);
  } finally {
    gh.cleanup();
    rmSync(cache, { force: true, recursive: true });
    s.done();
  }
});

test('every phase has a file of instructions, and every file belongs to a phase', () => {
  const phases = Object.keys(REFERENCES) as Phase[];
  for (const phase of phases) assert.ok(existsSync(instructionsPath(phase)), phase);
  const files = readdirSync(path.dirname(instructionsPath('review')));
  assert.deepEqual(files.toSorted(), [...new Set(Object.values(REFERENCES))].toSorted());
});

function checks(status: string, conclusion: string | null): string {
  const contexts = { nodes: [{ conclusion, name: 'unit', status }] };
  const committedDate = new Date().toISOString();
  const head = { nodes: [{ commit: { committedDate, statusCheckRollup: { contexts } } }] };
  return JSON.stringify({ data: { repository: { pullRequest: gql({ head }) }, viewer: me } });
}

test('ship.ts next and watch print the path of the phase instructions', () => {
  const s = sandbox();
  const url = 'https://github.com/o/r/pull/1';
  function phase(command: string[], graphql: string): { instructions: string; phase: string } {
    const gh = fakeGh([
      { match: ['pr', 'view'], stdout: JSON.stringify({ author: me, baseRefName: 'main', number: 1, url }) },
      { match: ['graphql'], stdout: graphql },
      { match: ['actions/runs'], stdout: '[]' },
      { match: ['activity'], stdout: '' },
    ]);
    try {
      const run = spawnSync('node', [SHIP, ...command, '--skip-local-review'], {
        encoding: 'utf8',
        env: { ...gh.env, XDG_CACHE_HOME: path.join(tmpdir(), 'ship-no-cache') },
      });
      const out = JSON.parse(run.stdout) as { instructions: string; phase: string };
      return { instructions: out.instructions, phase: out.phase };
    } finally {
      gh.cleanup();
    }
  }
  try {
    writeFileSync('.git/info/exclude', 'origin.git\n');
    s.commit('b.txt', 'b\n');
    s.sh('push', '-q', 'origin', 'feature');
    const running = checks('IN_PROGRESS', null);
    assert.deepEqual(phase(['next'], running), { instructions: instructionsPath('watch'), phase: 'watch' });
    const failed = checks('COMPLETED', 'FAILURE');
    assert.deepEqual(phase(['watch'], failed), { instructions: instructionsPath('address'), phase: 'address' });
  } finally {
    s.done();
  }
});

test('ship.ts next stops with the error when it cannot fetch the base', () => {
  const s = sandbox();
  const gh = fakeGh([
    { code: 1, match: ['pr', 'view'], stderr: 'no pull requests found for branch "feature"' },
    { match: ['repo', 'view'], stdout: 'o/r' },
  ]);
  try {
    s.commit('b.txt', 'b\n');
    s.sh('remote', 'set-url', 'origin', path.join(process.cwd(), 'missing.git'));
    const run = spawnSync('node', [SHIP, 'next', 'main'], {
      encoding: 'utf8',
      env: { ...gh.env, XDG_CACHE_HOME: path.join(process.cwd(), 'cache') },
    });
    assert.equal(run.status, 1, run.stdout);
    assert.match(run.stderr, /git fetch origin main failed/u);
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('unplacedAttachments lists the attachments that the body does not reference where gh resolves them', () => {
  const body = '![Before](./before.png) <img src="shots/after.png"> ![Other](../repo/other.png "title")';
  const files = [
    '/job/before.png',
    '/job/shots/after.png',
    '/repo/other.png',
    '/elsewhere/before.png',
    '/job/missing.png',
  ];
  assert.deepEqual(unplacedAttachments(body, ['/job', '/repo'], files), ['/elsewhere/before.png', '/job/missing.png']);
  assert.deepEqual(unplacedAttachments('![Shot](./shot.png)', ['/job', '/repo'], ['/repo/shot.png']), []);
});

test('parseWorktrees reads each worktree with its branch, and worktreePath puts a new one beside the main checkout', () => {
  const porcelain = [
    'worktree /src/app\nHEAD abc\nbranch refs/heads/main',
    'worktree /src/app-fix\nHEAD def\nbranch refs/heads/fix/a',
    'worktree /tmp/x\nHEAD 123\ndetached',
  ].join('\n\n');
  assert.deepEqual(parseWorktrees(`${porcelain}\n`), [
    { branch: 'main', path: '/src/app' },
    { branch: 'fix/a', path: '/src/app-fix' },
    { branch: undefined, path: '/tmp/x' },
  ]);
  assert.equal(worktreePath('/src/app', 'fix/a'), '/src/app-fix-a');
});

function prView(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    headRefName: 'feature',
    isCrossRepository: false,
    state: 'OPEN',
    url: 'https://github.com/o/r/pull/1',
    ...overrides,
  });
}

function shipWorktree(env: NodeJS.ProcessEnv): { checkout: string; created: boolean } {
  const run = spawnSync('node', [SHIP, 'worktree', '1'], { encoding: 'utf8', env });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout) as { checkout: string; created: boolean };
}

test('ship.ts worktree reuses the checkout of the branch, or fetches it and adds one', () => {
  const s = sandbox();
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: prView() },
    { match: ['repo', 'view'], stdout: 'o/r' },
  ]);
  try {
    const here = s.sh('rev-parse', '--show-toplevel');
    const current = shipWorktree(gh.env);
    assert.equal(current.checkout, here);
    assert.equal(current.created, false);

    s.commit('b.txt', 'b\n');
    s.sh('push', '-q', 'origin', 'feature');
    s.sh('checkout', '-q', 'main');
    s.sh('branch', '-qD', 'feature');
    const added = shipWorktree(gh.env);
    assert.equal(added.created, true);
    assert.equal(added.checkout, `${here}-feature`);
    assert.equal(git(added.checkout, 'branch', '--show-current'), 'feature');
    assert.equal(shipWorktree(gh.env).created, false);
    rmSync(added.checkout, { force: true, recursive: true });
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('ship.ts worktree refuses a closed PR, a fork and a PR in another repository', () => {
  const s = sandbox();
  try {
    for (const [view, message] of [
      [prView({ state: 'MERGED' }), /is merged/u],
      [prView({ isCrossRepository: true }), /fork/u],
      [prView({ url: 'https://github.com/x/y/pull/1' }), /not in o\/r/u],
    ] as const) {
      const gh = fakeGh([
        { match: ['pr', 'view'], stdout: view },
        { match: ['repo', 'view'], stdout: 'o/r' },
      ]);
      const run = spawnSync('node', [SHIP, 'worktree', '1'], { encoding: 'utf8', env: gh.env });
      gh.cleanup();
      assert.equal(run.status, 1);
      assert.match(run.stderr, message);
    }
  } finally {
    s.done();
  }
});

test('ship.ts review --clean --nits records the nit fixes after a clean review, so next asks for no new round', () => {
  const s = sandbox();
  const gh = fakeGh([
    { code: 1, match: ['pr', 'view'], stderr: 'no pull requests found for branch "feature"' },
    { match: ['repo', 'view'], stdout: 'o/r' },
  ]);
  const cache = mkdtempSync(path.join(tmpdir(), 'ship-cache-'));
  const env = { ...gh.env, XDG_CACHE_HOME: cache };
  function ship(...args: string[]) {
    return spawnSync('node', [SHIP, ...args, 'main'], { encoding: 'utf8', env });
  }
  try {
    writeFileSync('.git/info/exclude', 'origin.git\n');
    s.commit('b.txt', 'b\n');
    assert.equal(ship('review').status, 0);
    s.commit('b.txt', 'b, nit fixed\n');
    assert.match(ship('review', '--found', '1', '--nits').stderr, /--nits goes with --clean/u);
    const nits = ship('review', '--clean', '--nits');
    assert.equal(nits.status, 0, nits.stderr);
    const next = JSON.parse(ship('next').stdout) as { phase: string };
    assert.notEqual(next.phase, 'review');
    assert.equal(ship('review').status, 0);
    assert.equal(ship('review', '--found', '1').status, 0);
    s.commit('b.txt', 'b, defect fixed\n');
    assert.match(ship('review', '--clean', '--nits').stderr, /no review to record/u);
  } finally {
    gh.cleanup();
    rmSync(cache, { force: true, recursive: true });
    s.done();
  }
});

test('ship.ts review records a result for the commit it was given, so later commits get the next round', () => {
  const s = sandbox();
  const gh = fakeGh([
    { code: 1, match: ['pr', 'view'], stderr: 'no pull requests found for branch "feature"' },
    { match: ['repo', 'view'], stdout: 'o/r' },
  ]);
  const cache = mkdtempSync(path.join(tmpdir(), 'ship-cache-'));
  function ship(...args: string[]) {
    const run = spawnSync('node', [SHIP, ...args, 'main'], {
      encoding: 'utf8',
      env: { ...gh.env, XDG_CACHE_HOME: cache },
    });
    assert.equal(run.stderr, '');
    return JSON.parse(run.stdout) as { head: string; phase: string; range: string; since: string | null };
  }
  try {
    writeFileSync('.git/info/exclude', 'origin.git\n');
    const first = s.commit('b.txt', 'b\n');
    ship('review');
    const second = s.commit('c.txt', 'c\n');
    assert.equal(ship('review', '--found', '1').head, first);
    const afterFindings = ship('review');
    assert.equal(afterFindings.since, first);
    assert.equal(s.diff(afterFindings.range), 'c.txt');

    s.commit('d.txt', 'd\n');
    assert.equal(ship('review', '--clean').head, second);
    assert.equal(ship('next').phase, 'review');
    const afterClean = ship('review');
    assert.equal(afterClean.since, second);
    assert.equal(s.diff(afterClean.range), 'd.txt');
  } finally {
    gh.cleanup();
    rmSync(cache, { force: true, recursive: true });
    s.done();
  }
});

test("ship.ts publish keeps the review rounds of my pull request, and resets those of someone else's", () => {
  const s = sandbox();
  const cache = mkdtempSync(path.join(tmpdir(), 'ship-cache-'));
  const file = path.join(cache, 'sship/o/r/1.json');
  const head = s.commit('b.txt', 'b\n');
  function roundsAfterPublish(author: string): number {
    const view = { author: { login: author }, headRefOid: head, state: 'OPEN', url: 'https://github.com/o/r/pull/1' };
    const gh = fakeGh([
      { match: ['pr', 'view'], stdout: JSON.stringify(view) },
      { match: ['user'], stdout: me.login },
    ]);
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify({ ...NO_REVIEWS, rounds: 1 }));
      const run = spawnSync('node', [SHIP, 'publish', 'main'], {
        encoding: 'utf8',
        env: { ...gh.env, XDG_CACHE_HOME: cache },
      });
      assert.equal(run.status, 0, run.stderr);
      return (JSON.parse(readFileSync(file, 'utf8')) as { rounds: number }).rounds;
    } finally {
      gh.cleanup();
    }
  }
  try {
    assert.equal(roundsAfterPublish(me.login), 1);
    assert.equal(roundsAfterPublish('someone'), 0);
  } finally {
    rmSync(cache, { force: true, recursive: true });
    s.done();
  }
});

test('ship.ts publish shows why the remote rejected a push, not only the first line', () => {
  const s = sandbox();
  const gh = fakeGh([]);
  try {
    s.commit('b.txt', 'b\n');
    const hook = path.join(process.cwd(), 'origin.git/hooks/pre-receive');
    writeFileSync(hook, '#!/bin/sh\necho "notice" >&2\necho "the push holds a secret" >&2\nexit 1\n', { mode: 0o755 });
    const run = spawnSync('node', [SHIP, 'publish', 'main'], { encoding: 'utf8', env: gh.env });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^ship\.ts: push failed: .*notice/u);
    assert.match(run.stderr, /the push holds a secret/u);
  } finally {
    gh.cleanup();
    s.done();
  }
});

test('ship.ts gives a one-line error outside a git repository, and names a detached HEAD', () => {
  const s = sandbox();
  const gh = fakeGh([]);
  const outside = mkdtempSync(path.join(tmpdir(), 'ship-outside-'));
  try {
    const run = spawnSync('node', [SHIP, 'next'], { cwd: outside, encoding: 'utf8', env: gh.env });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^ship\.ts: fatal: not a git repository[^\n]*\n$/u);
    s.commit('b.txt', 'b\n');
    s.sh('checkout', '-q', '--detach');
    const detached = spawnSync('node', [SHIP, 'review', 'main'], { encoding: 'utf8', env: gh.env });
    assert.match(detached.stderr, /HEAD is detached/u);
  } finally {
    gh.cleanup();
    rmSync(outside, { force: true, recursive: true });
    s.done();
  }
});
