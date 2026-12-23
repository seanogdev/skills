import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toLoan } from '../src/loans.js';
import { loanRow } from '../src/ui/rows.js';

test('a loan with no due day has no badge', () => {
  assert.equal(loanRow(toLoan({ id: 1, tool: 'Saw' }), '2041-05-01'), 'Saw ');
});
