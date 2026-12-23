import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fuelOwed, fuelTotal } from '../src/fuel.js';

const sales = [
  { litres: 20, paid: true, pence: 3000 },
  { litres: 5, paid: false, pence: 750 },
];

test('adds up the litres sold', () => {
  assert.equal(fuelTotal(sales), 25);
});

test('counts only unpaid sales as owed', () => {
  assert.equal(fuelOwed(sales), 750);
});
