/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

import {
  answeredUrls,
  blocked,
  checksState,
  ghField,
  hidesNewComment,
  jobOf,
  planActions,
  prTarget,
  unseenReplyId,
  pool,
  rounds,
  leftOpen,
  validateDecisions,
} from '../../skills/sfix/scripts/lib.ts';
import type { Action, Check, Decision, Feedback, Fetched, Thread } from '../../skills/sfix/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';

const URL = 'https://github.com/o/r/pull/1';
const FETCH = path.join(import.meta.dirname, '../../skills/sfix/scripts/fetch.ts');
const CHECKS = path.join(import.meta.dirname, '../../skills/sfix/scripts/checks.ts');

function thread(id: string, overrides: Partial<Thread> = {}): Thread {
  return {
    commentCount: 1,
    comments: [{ author: 'rev', body: 'x', databaseId: 100, id: `${id}-c0`, isBot: false, url: `${URL}#${id}` }],
    id,
    isBot: false,
    isOutdated: false,
    isResolved: false,
    line: 3,
    path: 'a.ts',
    userVotes: [],
    ...overrides,
  };
}

function comment(id: string, overrides: Partial<Feedback> = {}): Feedback {
  return { author: 'rev', body: 'x', id, isBot: false, url: `${URL}#${id}`, userVotes: [], ...overrides };
}

function fetched(overrides: Partial<Fetched> = {}): Fetched {
  return {
    base: 'main',
    conversation: [],
    me: 'me',
    number: 1,
    pr: URL,
    repo: 'o/r',
    reviews: [],
    threads: [],
    ...overrides,
  };
}

function kinds(actions: Action[]): string[] {
  return actions.map((action) => `${action.kind}:${'id' in action ? action.id : ''}`);
}

test('validateDecisions refuses unknown ids, duplicates and bad outcomes', () => {
  const f = fetched({ threads: [thread('T1')] });
  assert.deepEqual(validateDecisions(f, [{ body: 'ok', id: 'T1', outcome: 'fixed' }]), []);
  assert.match(validateDecisions(f, [{ body: 'ok', id: 'T9', outcome: 'fixed' }])[0], /no unresolved/u);
  assert.match(
    validateDecisions(f, [
      { body: 'a', id: 'T1', outcome: 'fixed' },
      { body: 'b', id: 'T1', outcome: 'fixed' },
    ])[0],
    /second decision/u,
  );
  assert.match(validateDecisions(f, [{ body: 'a', id: 'T1', outcome: 'done' }])[0], /outcome must be/u);
  assert.match(validateDecisions(f, {})[0], /array/u);
});

test('validateDecisions checks body, label, outdated and sha rules', () => {
  const f = fetched({ conversation: [comment('C1')], threads: [thread('T1'), thread('T2', { isOutdated: true })] });
  function err(decision: Decision): string[] {
    return validateDecisions(f, [decision]);
  }
  assert.match(err({ id: 'T1', outcome: 'fixed' })[0], /needs a body/u);
  assert.match(err({ body: 'no', id: 'T1', outcome: 'settled' })[0], /no reply/u);
  assert.match(err({ body: 'x', id: 'T1', outcome: 'outdated' })[0], /outdated thread/u);
  assert.deepEqual(err({ body: 'x', id: 'T2', outcome: 'outdated' }), []);
  assert.match(err({ body: 'x', id: 'C1', outcome: 'fixed' })[0], /label/u);
  assert.deepEqual(err({ id: 'C1', outcome: 'settled' }), []);
  assert.match(err({ body: 'in {sha}', id: 'T1', outcome: 'fixed' })[0], /no commit/u);
  assert.match(err({ body: 'done', commit: 'HEAD', id: 'T1', outcome: 'fixed' })[0], /no \{sha\}/u);
});

test('planActions replies, votes and resolves a thread, and links the sha', () => {
  const f = fetched({ threads: [thread('T1')] });
  const links = new Map([['HEAD', '[abc](https://github.com/o/r/commit/abcdef)']]);
  const actions = planActions(f, [{ body: 'Fixed in {sha}.', commit: 'HEAD', id: 'T1', outcome: 'fixed' }], links);
  assert.deepEqual(kinds(actions), ['thread-reply:T1', 'vote:T1', 'resolve:T1']);
  assert.deepEqual(actions[0], {
    body: 'Fixed in [abc](https://github.com/o/r/commit/abcdef).',
    databaseId: 100,
    id: 'T1',
    kind: 'thread-reply',
  });
  assert.deepEqual(actions[1], { content: 'THUMBS_UP', id: 'T1', kind: 'vote', subject: 'T1-c0' });
});

test('planActions votes down only a declined bot comment, and never over an existing vote', () => {
  const f = fetched({
    threads: [thread('H'), thread('B', { isBot: true }), thread('V', { userVotes: ['THUMBS_UP'] })],
  });
  const actions = planActions(
    f,
    [
      { body: 'no', id: 'H', outcome: 'declined' },
      { body: 'no', id: 'B', outcome: 'declined' },
      { body: 'yes', id: 'V', outcome: 'fixed' },
    ],
    new Map(),
  );
  const votes = actions.filter((action) => action.kind === 'vote');
  assert.deepEqual(
    votes.map((vote) => vote.kind === 'vote' && `${vote.id}:${vote.content}`),
    ['B:THUMBS_DOWN'],
  );
});

test('planActions leaves an asked item open and unvoted', () => {
  const f = fetched({ threads: [thread('T1')] });
  assert.deepEqual(kinds(planActions(f, [{ body: 'Which one?', id: 'T1', outcome: 'asked' }], new Map())), [
    'thread-reply:T1',
  ]);
});

test('planActions groups review and conversation replies into one comment', () => {
  const f = fetched({ conversation: [comment('C1')], reviews: [comment('R1')] });
  const actions = planActions(
    f,
    [
      { body: 'Fixed.', id: 'R1', label: 'naming', outcome: 'fixed' },
      { body: 'Which file?', id: 'C1', label: 'perf', outcome: 'asked' },
    ],
    new Map(),
  );
  const [posted] = actions;
  assert.equal(posted.kind, 'comment');
  assert.equal(
    posted.kind === 'comment' && posted.body,
    `- Re [naming](${URL}#R1): Fixed.\n- Re [perf](${URL}#C1): Which file?`,
  );
  assert.deepEqual(kinds(actions.slice(1)), ['vote:R1', 'hide:R1']);
  assert.equal(posted.kind === 'comment' && hidesNewComment(posted, actions), false);
});

test('hidesNewComment hides the new reply once everything it answers is hidden', () => {
  const f = fetched({ reviews: [comment('R1')] });
  const actions = planActions(f, [{ body: 'Fixed.', id: 'R1', label: 'x', outcome: 'fixed' }], new Map());
  const [posted] = actions;
  assert.ok(posted.kind === 'comment' && hidesNewComment(posted, actions));
});

test('planActions settles a bot tally comment without a reply or a vote', () => {
  const f = fetched({ conversation: [comment('C1', { isBot: true })] });
  assert.deepEqual(kinds(planActions(f, [{ id: 'C1', outcome: 'settled' }], new Map())), ['hide:C1']);
});

test('planActions hides an earlier me reply once nothing it answers is open', () => {
  const answer = comment('M1', {
    author: 'me',
    body: `- Re [a](${URL}#C1): Which one?\n- Re [b](${URL}#gone): Fixed.`,
  });
  const f = fetched({ conversation: [comment('C1'), answer] });
  assert.deepEqual(kinds(planActions(f, [], new Map())), []);
  assert.deepEqual(kinds(planActions(f, [{ id: 'C1', outcome: 'settled' }], new Map())), ['hide:C1', 'hide:M1']);
});

test('blocked holds back hiding an earlier me reply while an item it answers stays open', () => {
  const answer = comment('M1', { author: 'me', body: `- Re [a](${URL}#C1): Fixed.` });
  const f = fetched({ conversation: [comment('C1'), answer] });
  const actions = planActions(f, [{ id: 'C1', outcome: 'settled' }], new Map());
  const [closes, earlier] = rounds(actions);
  assert.deepEqual(kinds(earlier), ['hide:M1']);
  assert.equal(blocked(earlier[0], leftOpen(closes)), true);
  assert.equal(blocked(earlier[0], leftOpen([])), false);
});

test('answeredUrls reads each Re line', () => {
  assert.deepEqual(answeredUrls(`- Re [a](${URL}#1): x\nnot this\n- Re [b c](${URL}#2): y`), [`${URL}#1`, `${URL}#2`]);
});

test('jobOf reads run and job ids from a check link', () => {
  assert.deepEqual(jobOf('https://github.com/o/r/actions/runs/12/job/34'), { jobId: 34, runId: 12 });
  assert.deepEqual(jobOf('https://github.com/o/r/actions/runs/12'), { jobId: undefined, runId: 12 });
  assert.deepEqual(jobOf('https://ci.example.com/build/9'), {});
});

function check(bucket: Check['bucket']): Check {
  return { bucket, link: '', name: bucket, workflow: '' };
}

test('checksState puts pending before failed, and failed before passed', () => {
  assert.equal(checksState([]), 'none');
  assert.equal(checksState([check('fail'), check('pending')]), 'pending');
  assert.equal(checksState([check('pass'), check('cancel')]), 'failed');
  assert.equal(checksState([check('pass'), check('skipping')]), 'passed');
});

test('rounds sends replies first, then votes and closes, then old reply comments', () => {
  const answer = comment('M1', { author: 'me', body: `- Re [a](${URL}#C1): Which one?` });
  const f = fetched({ conversation: [comment('C1'), answer], threads: [thread('T1')] });
  const actions = planActions(
    f,
    [
      { body: 'Fixed.', id: 'T1', outcome: 'fixed' },
      { id: 'C1', outcome: 'settled' },
    ],
    new Map(),
  );
  assert.deepEqual(
    rounds(actions).map((round) => kinds(round)),
    [['thread-reply:T1'], ['vote:T1', 'resolve:T1', 'hide:C1'], ['hide:M1']],
  );
});

test('blocked holds back the vote and close of an item whose reply failed', () => {
  const f = fetched({ reviews: [comment('R1')], threads: [thread('T1'), thread('T2')] });
  const actions = planActions(
    f,
    [
      { body: 'Fixed.', id: 'T1', outcome: 'fixed' },
      { body: 'Fixed.', id: 'T2', outcome: 'fixed' },
      { body: 'Fixed.', id: 'R1', label: 'x', outcome: 'fixed' },
    ],
    new Map(),
  );
  const failed = actions.filter(
    (action) => (action.kind === 'thread-reply' && action.id === 'T1') || action.kind === 'comment',
  );
  const skip = leftOpen(failed);
  const [, second] = rounds(actions);
  assert.deepEqual(kinds(second.filter((action) => !blocked(action, skip))), ['vote:T2', 'resolve:T2']);
});

test('pool keeps at most the limit in flight and keeps the order of results', async () => {
  let running = 0;
  let peak = 0;
  const out = await pool([5, 1, 4, 2, 3], 2, async (value) => {
    running += 1;
    peak = Math.max(peak, running);
    await sleep(value);
    running -= 1;
    return value * 10;
  });
  assert.equal(peak, 2);
  assert.deepEqual(out, [50, 10, 40, 20, 30]);
});

test('planActions votes on the reply in a resolved thread instead of resolving it', () => {
  const f = fetched({ threads: [thread('T1', { isResolved: true, seenId: 'T1-c9' })] });
  for (const outcome of ['fixed', 'asked'] as const) {
    const actions = planActions(f, [{ body: 'Ok.', id: 'T1', outcome }], new Map());
    assert.ok(
      actions.some((action) => action.kind === 'vote' && action.content === 'THUMBS_UP' && action.subject === 'T1-c9'),
    );
    assert.ok(!actions.some((action) => action.kind === 'resolve'));
  }
  assert.deepEqual(kinds(planActions(f, [{ id: 'T1', outcome: 'settled' }], new Map())), ['vote:T1']);
  const declined = planActions(f, [{ body: 'No.', id: 'T1', outcome: 'declined' }], new Map());
  assert.ok(
    declined.some((action) => action.kind === 'vote' && action.content === 'THUMBS_DOWN' && action.subject === 'T1-c9'),
  );
});

test('blocked holds back the vote on a resolved thread whose reply failed', () => {
  const f = fetched({ threads: [thread('T1', { isResolved: true, seenId: 'T1-c9' })] });
  const actions = planActions(f, [{ body: 'Ok.', id: 'T1', outcome: 'fixed' }], new Map());
  const skip = leftOpen(actions.filter((action) => action.kind === 'thread-reply'));
  assert.deepEqual(
    actions.filter((action) => !blocked(action, skip)),
    [],
  );
});

function reply(author: string, id: string, reacted = false) {
  return { author, id, reacted };
}

test('unseenReplyId keeps a resolved thread only for an unreacted reviewer reply after mine', () => {
  assert.equal(unseenReplyId('me', [reply('rev', 'a'), reply('me', 'b'), reply('rev', 'c')]), 'c');
  assert.equal(unseenReplyId('me', [reply('rev', 'a'), reply('me', 'b'), reply('rev', 'c', true)]), undefined);
  assert.equal(unseenReplyId('me', [reply('rev', 'a'), reply('rev', 'b')]), undefined);
  assert.equal(unseenReplyId('me', [reply('rev', 'a'), reply('me', 'b')]), undefined);
});

test('prTarget reads a number or github.com url, and leaves a branch to gh pr view', () => {
  assert.deepEqual(prTarget('#12'), { number: 12, owner: '{owner}', repo: '{repo}' });
  assert.deepEqual(prTarget('12'), { number: 12, owner: '{owner}', repo: '{repo}' });
  assert.deepEqual(prTarget('https://github.com/o/r/pull/12/files'), { number: 12, owner: 'o', repo: 'r' });
  assert.equal(prTarget('feature/12'), undefined);
  assert.equal(prTarget('https://ghe.example.com/o/r/pull/12'), undefined);
});

test('ghField fills placeholders in with -F and keeps other values strings with -f', () => {
  assert.deepEqual(ghField('owner', '{owner}'), ['-F', 'owner={owner}']);
  assert.deepEqual(ghField('owner', '123'), ['-f', 'owner=123']);
});

const EMPTY = { nodes: [], pageInfo: { hasPreviousPage: false } };
const FETCH_REPLY = JSON.stringify({
  data: {
    repository: {
      nameWithOwner: 'o/r',
      pullRequest: {
        baseRefName: 'main',
        comments: EMPTY,
        commits: { nodes: [] },
        mergeable: 'MERGEABLE',
        number: 1,
        reviewThreads: EMPTY,
        reviews: EMPTY,
        state: 'OPEN',
        url: URL,
      },
    },
    viewer: { login: 'me' },
  },
});

test('fetch.ts reads a PR named by url or number in one gh call, with no gh pr view', () => {
  const gh = fakeGh([{ match: ['graphql'], stdout: FETCH_REPLY }]);
  try {
    for (const arg of [URL, '#1']) {
      const out = JSON.parse(execFileSync('node', [FETCH, arg], { encoding: 'utf8', env: gh.env })) as { pr: string };
      assert.equal(out.pr, URL);
    }
    const calls = gh.calls().map((c) => c.args);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((args) => args[1] === 'graphql'));
    assert.ok(calls[1].includes('owner={owner}'));
  } finally {
    gh.cleanup();
  }
});

test('planActions marks a noted comment with a party emoji, and leaves it visible', () => {
  const f = fetched({ conversation: [comment('C1')], reviews: [comment('R1', { userVotes: ['THUMBS_UP'] })] });
  const decisions: Decision[] = [
    { id: 'C1', outcome: 'noted' },
    { id: 'R1', outcome: 'noted' },
  ];
  assert.deepEqual(validateDecisions(f, decisions), []);
  assert.deepEqual(planActions(f, decisions, new Map()), [
    { content: 'HOORAY', id: 'C1', kind: 'vote', subject: 'C1' },
    { content: 'HOORAY', id: 'R1', kind: 'vote', subject: 'R1' },
  ]);
});

test('validateDecisions refuses noted for a thread, a bot, a review that requests changes, or with a reply', () => {
  const f = fetched({
    conversation: [comment('C1'), comment('B1', { isBot: true })],
    threads: [thread('T1')],
  });
  for (const id of ['T1', 'B1']) assert.match(validateDecisions(f, [{ id, outcome: 'noted' }])[0], /only a person/u);
  assert.match(validateDecisions(f, [{ body: 'ta', id: 'C1', outcome: 'noted' }])[0], /no reply/u);
  const review = fetched({ reviews: [comment('R1', { state: 'CHANGES_REQUESTED' })] });
  assert.match(validateDecisions(review, [{ id: 'R1', outcome: 'noted' }])[0], /requests changes/u);
});

function apiComment(id: string, isMinimized: boolean, noted: boolean) {
  return {
    author: { __typename: 'User', login: 'rev' },
    body: 'lgtm',
    down: { viewerHasReacted: false },
    id,
    isMinimized,
    noted: { viewerHasReacted: noted },
    up: { viewerHasReacted: true },
    url: `${URL}#${id}`,
  };
}

test('fetch.ts leaves out hidden and noted comments, but not a noted review that requests changes', () => {
  const answer = JSON.parse(FETCH_REPLY) as {
    data: { repository: { pullRequest: Record<'comments' | 'reviews', { nodes: unknown[] }> } };
  };
  const { pullRequest } = answer.data.repository;
  pullRequest.comments.nodes = [
    apiComment('C1', false, false),
    apiComment('C2', true, false),
    apiComment('C3', false, true),
  ];
  pullRequest.reviews.nodes = [
    { ...apiComment('R1', false, false), state: 'COMMENTED' },
    { ...apiComment('R2', false, true), state: 'APPROVED' },
    { ...apiComment('R3', false, true), state: 'CHANGES_REQUESTED' },
    { ...apiComment('R4', true, true), state: 'CHANGES_REQUESTED' },
  ];
  const gh = fakeGh([{ match: ['graphql'], stdout: JSON.stringify(answer) }]);
  try {
    const out = JSON.parse(execFileSync('node', [FETCH, URL], { encoding: 'utf8', env: gh.env })) as Fetched;
    assert.deepEqual(
      [...out.conversation, ...out.reviews].map((item) => item.id),
      ['C1', 'R1', 'R3'],
    );
  } finally {
    gh.cleanup();
  }
});

test('checks.ts says when it cannot read the base runs, instead of listing none', () => {
  const failing = [
    { bucket: 'fail', link: 'https://github.com/o/r/actions/runs/7/job/8', name: 'test', workflow: 'CI' },
  ];
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: JSON.stringify({ baseRefName: 'main', headRefOid: 'abc', url: URL }) },
    { match: ['pr', 'checks'], stdout: JSON.stringify(failing) },
    { code: 1, match: ['run', 'list'], stderr: 'HTTP 502: Bad Gateway' },
  ]);
  try {
    const out = JSON.parse(
      execFileSync('node', [CHECKS, '1'], {
        encoding: 'utf8',
        env: gh.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    ) as { failing: { base: unknown }[] };
    assert.deepEqual(out.failing[0].base, { error: 'HTTP 502: Bad Gateway' });
    assert.deepEqual(
      gh
        .calls()
        .find((call) => call.args[1] === 'view')
        ?.args.slice(0, 3),
      ['pr', 'view', '1'],
    );
  } finally {
    gh.cleanup();
  }
});

test('checks.ts --no-wait lists a failing check at once while another is pending, with base runs from the PR repo', () => {
  const checks = [
    { bucket: 'fail', link: 'https://github.com/o/r/actions/runs/7/job/8', name: 'test', workflow: 'CI' },
    { bucket: 'pending', link: 'https://github.com/o/r/actions/runs/7/job/9', name: 'build', workflow: 'CI' },
  ];
  const runs = [{ conclusion: 'success', url: 'https://github.com/o/r/actions/runs/6' }];
  const gh = fakeGh([
    { match: ['pr', 'view'], stdout: JSON.stringify({ baseRefName: 'main', headRefOid: 'abc', url: URL }) },
    { code: 8, match: ['pr', 'checks'], stdout: JSON.stringify(checks) },
    { match: ['run', 'list', '--repo', 'github.com/o/r'], stdout: JSON.stringify(runs) },
  ]);
  try {
    const out = JSON.parse(
      execFileSync('node', [CHECKS, URL, '--no-wait'], {
        encoding: 'utf8',
        env: gh.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 20_000,
      }),
    ) as { failing: { base: unknown; name: string }[]; pending: string[]; state: string };
    assert.equal(out.state, 'pending');
    assert.deepEqual(out.pending, ['build']);
    assert.deepEqual(
      out.failing.map(({ base, name }) => ({ base, name })),
      [{ base: runs, name: 'test' }],
    );
    assert.equal(gh.calls().filter((call) => call.args[1] === 'checks').length, 1);
  } finally {
    gh.cleanup();
  }
});
