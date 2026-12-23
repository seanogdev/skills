import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lateFee } from '../src/fees.js';

test('charges 20 cents for each day a toy is late', () => {
  assert.equal(lateFee({ due: '2030-05-01' }, '2030-05-04'), 60);
});

test('stops at 5 euro', () => {
  assert.equal(lateFee({ due: '2030-05-01' }, '2030-08-01'), 500);
});
