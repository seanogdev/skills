import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deposit } from '../src/deposits.js';

test('takes 10 euro for each toy worth more than 30', () => {
  assert.equal(deposit([{ value: 3001 }, { value: 3000 }]), 1000);
});
