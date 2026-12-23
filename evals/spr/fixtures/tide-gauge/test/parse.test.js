import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseReading } from '../src/gauge/parse.js';

test('reads the height', () => {
  assert.equal(parseReading('2031-04-02T06:00Z,3.41').metres, 3.41);
});
