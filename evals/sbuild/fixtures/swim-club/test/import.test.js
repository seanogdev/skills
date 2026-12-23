import assert from 'node:assert/strict';
import { test } from 'node:test';

import { importSwimmers } from '../src/import.js';
import { laneList } from '../src/lanes.js';
import { createStore } from '../src/store.js';

test('an import adds each row to its lane', () => {
  const store = createStore();
  importSwimmers(store, [
    { email: 'Ona@example.org', lane: 2, name: 'Ona Reyes' },
    { email: 'piet@example.org', lane: 2, name: 'Piet Vos' },
  ]);
  assert.deepEqual(laneList(store, 2), ['Ona Reyes', 'Piet Vos']);
});
