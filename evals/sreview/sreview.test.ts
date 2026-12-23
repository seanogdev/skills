/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

import {
  bodyWithMoved,
  commentableLines,
  draftErrors,
  lastReview,
  place,
  prTarget,
  refsIn,
  reviewPayload,
} from '../../skills/sreview/scripts/lib.ts';
import type { Commentable, DraftComment, Review } from '../../skills/sreview/scripts/lib.ts';
import { fakeGh } from '../_shared/fake-gh.ts';

test('refsIn finds #n, owner/repo#n and URLs once each, in order', () => {
  const text = [
    'Supersedes #12, see o/other#3.',
    'Also https://github.com/o/r/pull/12 and https://github.com/x/y/issues/9#issuecomment-1',
    'Colour #fff and a/b/c#4 are not refs.',
  ].join('\n');
  assert.deepEqual(refsIn(text, 'o/r'), [
    { number: 12, repo: 'o/r' },
    { number: 3, repo: 'o/other' },
    { number: 9, repo: 'x/y' },
  ]);
});

function review(overrides: Partial<Review>): Review {
  return {
    author: 'me',
    body: '',
    commit: 'c1',
    state: 'COMMENTED',
    submittedAt: '2026-01-01T00:00:00Z',
    url: 'u1',
    ...overrides,
  };
}

test('lastReview takes my newest submitted review with a commit', () => {
  const reviews = [
    review({ url: 'old' }),
    review({ submittedAt: '2026-03-01T00:00:00Z', url: 'newest' }),
    review({ author: 'them', submittedAt: '2026-04-01T00:00:00Z', url: 'theirs' }),
    review({ state: 'PENDING', submittedAt: undefined, url: 'pending' }),
  ];
  assert.equal(lastReview(reviews, 'me')?.url, 'newest');
  assert.equal(lastReview(reviews, 'nobody'), undefined);
});

const PATCH = [
  '@@ -10,4 +10,5 @@ fn',
  ' keep',
  '-old',
  '+new',
  '+added',
  ' tail',
  '@@ -40,2 +41,2 @@',
  ' a',
  '+b',
].join('\n');

test('commentableLines maps each side to its hunk', () => {
  const c = commentableLines(PATCH);
  assert.deepEqual(
    [...c.RIGHT],
    [
      [10, 0],
      [11, 0],
      [12, 0],
      [13, 0],
      [41, 1],
      [42, 1],
    ],
  );
  assert.deepEqual(
    [...c.LEFT],
    [
      [10, 0],
      [11, 0],
      [12, 0],
      [40, 1],
    ],
  );
  assert.equal(commentableLines().RIGHT.size, 0);
  assert.equal(commentableLines(null).RIGHT.size, 0);
});

function draftComment(overrides: Partial<DraftComment>): DraftComment {
  return { body: 'x', line: 11, path: 'a.ts', ...overrides };
}

test('place keeps anchored comments inline and moves the rest', () => {
  const files = new Map<string, Commentable>([['a.ts', commentableLines(PATCH)]]);
  const ok = [draftComment({}), draftComment({ line: 13, startLine: 10 }), draftComment({ line: 11, side: 'LEFT' })];
  const bad = [
    draftComment({ line: 30 }),
    draftComment({ path: 'b.ts' }),
    draftComment({ line: 41, startLine: 13 }),
    draftComment({ line: 13, side: 'LEFT' }),
  ];
  const { inline, moved } = place([...ok, ...bad], files);
  assert.deepEqual(inline, ok);
  assert.deepEqual(moved, bad);
});

function errorsFor(comment: object): string {
  return draftErrors({ body: '', comments: [comment] }).join('\n');
}

test('draftErrors checks the shape of every comment', () => {
  assert.match(draftErrors({ comments: [] })[0], /must be/u);
  assert.deepEqual(draftErrors({ body: '', comments: [{ body: 'x', line: 1, path: 'a' }] }), []);
  assert.match(errorsFor({ body: 'x', line: 0, path: 'a' }), /positive integer/u);
  assert.match(errorsFor({ body: 'x', line: 3, path: 'a', startLine: 3 }), /startLine/u);
  assert.match(errorsFor({ body: ' ', line: 3, path: 'a' }), /needs a body/u);
  assert.match(errorsFor({ body: 'x', line: 3, path: 'a', side: 'UP' }), /side must be/u);
  assert.match(errorsFor({ body: '```suggestion\ny\n```', line: 3, path: 'a', side: 'LEFT' }), /RIGHT-side/u);
});

test('bodyWithMoved names each moved comment and drops its suggestion fence', () => {
  assert.equal(bodyWithMoved('Body', []), 'Body');
  const out = bodyWithMoved('Body', [
    { body: 'Use this:\n```suggestion\ny\n```', line: 9, path: 'a.ts', startLine: 7 },
  ]);
  assert.equal(out, 'Body\n\n---\n\n**`a.ts:7-9`**\n\nUse this:\n```\ny\n```');
});

test('reviewPayload posts a COMMENT review on the given commit', () => {
  const p = reviewPayload('sha', 'Body', [
    { body: 'one', line: 4, path: 'a.ts' },
    { body: 'two', line: 9, path: 'a.ts', side: 'LEFT', startLine: 7 },
  ]);
  assert.deepEqual(p, {
    body: 'Body',
    comments: [
      { body: 'one', line: 4, path: 'a.ts', side: 'RIGHT' },
      { body: 'two', line: 9, path: 'a.ts', side: 'LEFT', start_line: 7, start_side: 'LEFT' },
    ],
    commit_id: 'sha',
    event: 'COMMENT',
  });
});

test('prTarget reads a number or github.com url, and leaves a branch to gh pr view', () => {
  assert.deepEqual(prTarget('#12'), { number: 12, owner: '{owner}', repo: '{repo}' });
  assert.deepEqual(prTarget('https://github.com/o/r/pull/12'), { number: 12, owner: 'o', repo: 'r' });
  assert.equal(prTarget('feature'), undefined);
});

test('fetch.ts reads a PR named by url without gh pr view', () => {
  const empty = { nodes: [], pageInfo: { hasPreviousPage: false } };
  const pr = {
    author: { login: 'them' },
    baseRefName: 'main',
    baseRefOid: 'b',
    body: '',
    closingIssuesReferences: { nodes: [] },
    comments: empty,
    commits: { nodes: [] },
    headRefName: 'feature',
    headRefOid: 'h',
    isDraft: false,
    number: 1,
    reviewThreads: empty,
    reviews: empty,
    state: 'OPEN',
    timelineItems: { nodes: [] },
    title: 't',
    url: 'https://github.com/o/r/pull/1',
  };
  const gh = fakeGh([
    { match: ['issueCount'], stdout: JSON.stringify({ data: { search: { issueCount: 3 } } }) },
    {
      match: ['graphql'],
      stdout: JSON.stringify({
        data: { repository: { nameWithOwner: 'o/r', pullRequest: pr }, viewer: { login: 'me' } },
      }),
    },
  ]);
  try {
    const fetch = path.join(import.meta.dirname, '../../skills/sreview/scripts/fetch.ts');
    const out = JSON.parse(execFileSync('node', [fetch, pr.url], { encoding: 'utf8', env: gh.env })) as {
      authorMergedPRs: number;
    };
    assert.equal(out.authorMergedPRs, 3);
    assert.ok(gh.calls().every((c) => c.args[0] === 'api'));
  } finally {
    gh.cleanup();
  }
});
