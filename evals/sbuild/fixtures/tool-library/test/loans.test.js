import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isLate, openLoans } from '../src/loans.js';
import { aLoan } from './build.js';

test('a loan is late the day after it was due', () => {
  assert.equal(isLate(aLoan(), '2031-03-10'), false);
  assert.equal(isLate(aLoan(), '2031-03-11'), true);
});

test('a loan with no due date is never late', () => {
  assert.equal(isLate(aLoan({ due: null }), '2031-03-11'), false);
});

test('open loans leaves out the returned ones', () => {
  const open = aLoan();
  assert.deepEqual(openLoans([open, aLoan({ returned: '2031-03-09' })]), [open]);
});
