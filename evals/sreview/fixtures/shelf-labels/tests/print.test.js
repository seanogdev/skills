import assert from 'node:assert/strict';
import { test } from 'node:test';

import { printLabel } from '../src/print.js';

test('a label has the title, then the authors', () => {
  const lines = [];
  printLabel({ authors: ['A. Reed', 'B. Moss'], title: 'Tides' }, { line: (text) => lines.push(text) });
  assert.deepEqual(lines, ['Tides', 'A. Reed, B. Moss']);
});
