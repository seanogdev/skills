/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { render, scanSource, textOf } from '../skills/ui-deslop/scripts/lib.ts';

function smells(path: string, source: string) {
  return scanSource(path, source).map((hit) => `${hit.line}:${hit.smell}`);
}

test('flags each smell once on a smelly component', () => {
  const source = [
    '<span className="font-mono uppercase tracking-widest text-xs">01 — OVERVIEW</span>',
    '<p>All files processed locally in your browser.</p>',
    '<span className="animate-pulse">LIVE</span>',
    '<button className="bg-indigo-500">Go</button>',
    '<div className="bg-gradient-to-br from-white to-slate-100" />',
    '<div className="backdrop-blur-md" />',
    '<div className="rounded-xl border shadow-sm p-4" />',
    '<h2>🚀 Fast Performance</h2>',
    '<h1>Supercharge your workflow</h1>',
    "<p>It's not just a dashboard — it's your command center.</p>",
    "const theme = { serif: 'Fraunces' };",
  ].join('\n');
  assert.deepEqual(smells('a.tsx', source), [
    '1:eyebrow',
    '1:eyebrow',
    '2:leakage',
    '3:telemetry',
    '3:telemetry',
    '4:purple',
    '5:gradient',
    '6:glass',
    '7:cards',
    '8:emoji',
    '9:copy',
    '10:copy',
    '11:faux-editorial',
  ]);
});

test('leaves restrained code alone', () => {
  const source = [
    '<h2>Project settings</h2>',
    '<button disabled={!selected}>Import</button>',
    'mutex.unlock();',
    'el.style.transform = "translateX(0)";',
    '// Built with care, a comment and not copy',
    '<span className={active ? "on" : "off"}>Status</span>',
  ].join('\n');
  assert.deepEqual(smells('b.tsx', source), []);
});

test('copy rules read strings, not identifiers', () => {
  assert.deepEqual(smells('c.ts', 'const streamline = unlock(seamless);'), []);
  assert.deepEqual(smells('c.ts', 'const title = "Unlock your potential";'), ['1:copy']);
});

test('finds a CSS eyebrow rule across lines', () => {
  const css = [
    'h1 { color: black; }',
    '.eyebrow {',
    '  text-transform: uppercase;',
    '  letter-spacing: 0.2em;',
    '  font-family: "JetBrains Mono", monospace;',
    '}',
  ].join('\n');
  assert.deepEqual(smells('s.css', css), ['2:eyebrow', '5:faux-editorial']);
});

test('style files have no copy text', () => {
  assert.equal(textOf('content: "Supercharge";', '.css'), '');
});

test('ignores symbols that are not emoji', () => {
  assert.deepEqual(smells('d.html', '<p>© 2026 ACME™ ↔</p>'), []);
});

test('renders a summary line', () => {
  assert.match(render(scanSource('a.tsx', '<div className="backdrop-blur" />')), /1 candidates \(glass: 1\)/u);
  assert.equal(render([]), 'No candidate smells found.\n');
});
