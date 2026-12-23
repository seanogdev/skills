/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { runSessions, sqaSessions } from '../../skills/sqa/scripts/lib.ts';

test('sqaSessions keeps only the sessions named sqa-', () => {
  const listing = JSON.stringify({ data: { sessions: ['sqa-shots', 'mine', 'x-sqa-1', 'sqa-a'] }, success: true });
  assert.deepEqual(sqaSessions(listing), ['sqa-shots', 'sqa-a']);
});

test('sqaSessions refuses a listing without sessions', () => {
  assert.throws(() => sqaSessions('{"success":false}'), /no sessions/u);
});

test("runSessions leaves another run's sessions alone", () => {
  const open = ['sqa-cart4f2a', 'sqa-cart4f2a-list', 'sqa-cart4f2ab-list', 'sqa-menu91bc-list'];
  assert.deepEqual(runSessions(open, 'cart4f2a'), ['sqa-cart4f2a', 'sqa-cart4f2a-list']);
});

test('runSessions refuses a missing run id, or one that could match another run', () => {
  for (const run of [undefined, '', 'cart-list', 'sqa-cart4f2a']) {
    assert.throws(() => runSessions(['sqa-cart4f2a'], run), /letters and digits.*sqa-cart4f2a/u);
  }
});
