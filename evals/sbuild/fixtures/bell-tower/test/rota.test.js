import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextPractice, ringersNeeded } from '../src/rota.js';

test('counts the bells nobody has said yes to', () => {
  const replies = [{ answer: 'yes' }, { answer: 'no' }, { answer: 'yes' }];
  assert.equal(ringersNeeded({ bells: 6, replies }), 4);
});

test('needs nobody when more say yes than there are bells', () => {
  assert.equal(ringersNeeded({ bells: 1, replies: [{ answer: 'yes' }, { answer: 'yes' }] }), 0);
});

test('the next practice is the first one from today', () => {
  const practices = [{ date: '2031-05-09' }, { date: '2031-05-02' }, { date: '2031-04-25' }];
  assert.equal(nextPractice(practices, '2031-05-01').date, '2031-05-02');
});
