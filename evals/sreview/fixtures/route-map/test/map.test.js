import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showWalk } from '../src/map.js';

test('draws a walk in its colour', () => {
  const strokes = [];
  const canvas = { line: (from, to, style) => strokes.push(style.colour) };
  showWalk(canvas, { colour: 'red', points: [[0, 0], [1, 1]] });
  assert.deepEqual(strokes, ['red']);
});
