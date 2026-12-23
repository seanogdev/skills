import assert from 'node:assert/strict';
import { test } from 'node:test';

import { laneList } from '../src/lanes.js';
import { signUp } from '../src/signup.js';
import { createStore } from '../src/store.js';

test('one form signs up each child', () => {
  const store = createStore();
  signUp(store, {
    children: [
      { lane: 1, name: 'Ada Lund' },
      { lane: 3, name: 'Bo Lund' },
    ],
    email: 'lund@example.org',
  });
  assert.deepEqual(laneList(store, 1), ['Ada Lund']);
  assert.deepEqual(laneList(store, 3), ['Bo Lund']);
});
