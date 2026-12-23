import assert from 'node:assert/strict';
import { test } from 'node:test';

import { receipt } from '../src/receipt.js';
import { aLoan, aTool } from './build.js';

test('a late return points the member at the desk', () => {
  assert.match(receipt(aLoan(), aTool(), '2031-03-12'), /Returned late: please see the desk/);
});
