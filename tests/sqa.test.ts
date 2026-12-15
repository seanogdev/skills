/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sqaSessions } from '../skills/sqa/scripts/lib.ts';

test('sqaSessions keeps only the sessions named sqa-', () => {
  const listing = JSON.stringify({ data: { sessions: ['sqa-shots', 'mine', 'x-sqa-1', 'sqa-a'] }, success: true });
  assert.deepEqual(sqaSessions(listing), ['sqa-shots', 'sqa-a']);
});

test('sqaSessions refuses a listing without sessions', () => {
  assert.throws(() => sqaSessions('{"success":false}'), /no sessions/u);
});
