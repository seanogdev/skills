import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const CLIP = path.join(import.meta.dirname, '../../skills/scopy/scripts/clip.ts');

const UNTOUCHED = 'copied before';

function runClip(input: string, args: string[]): { clipboard: string; stderr: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'scopy-'));
  try {
    const out = path.join(dir, 'clipboard');
    writeFileSync(path.join(dir, 'pbcopy'), '#!/bin/sh\ncat > "$CLIPBOARD"\n');
    chmodSync(path.join(dir, 'pbcopy'), 0o755);
    writeFileSync(out, UNTOUCHED);
    const { stderr } = spawnSync(process.execPath, [CLIP, ...args], {
      encoding: 'utf8',
      env: { ...process.env, CLIPBOARD: out, PATH: `${dir}${path.delimiter}${process.env.PATH}` },
      input,
    });
    return { clipboard: readFileSync(out, 'utf8'), stderr };
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

function clip(input: string, ...args: string[]): string {
  const { clipboard, stderr } = runClip(input, args);
  assert.equal(stderr, '');
  return clipboard;
}

test('flattens headings to bold', () => {
  assert.equal(clip('# One\n\ntext\n\n### Two\n'), '**One**\n\ntext\n\n**Two**\n');
});

test('leaves # lines in a fenced code block alone', () => {
  const code = '```sh\n# a comment\nls\n```\n';
  assert.equal(clip(`${code}# After\n`), `${code}**After**\n`);
});

test('closes a fence only on the same character, at least as long, with nothing after it', () => {
  const code = '````md\n```sh\n# a\n```\n~~~~\n# b\n````js\n# c\n````\n';
  assert.equal(clip(`${code}# After\n`), `${code}**After**\n`);
});

test('leaves # lines in an indented fence alone', () => {
  const code = '- item\n\n  ~~~\n  x\n# a\n  ~~~\n';
  assert.equal(clip(`${code}# After\n`), `${code}**After**\n`);
});

test('does not take inline code in triple backticks for a fence', () => {
  assert.equal(clip('```npm test``` runs it\n# After\n'), '```npm test``` runs it\n**After**\n');
});

test('does not double the markers of bold text in a heading', () => {
  assert.equal(clip('## **Bold** title\n## All __bold__\n## **Whole**\n'), '**Bold title**\n**All bold**\n**Whole**\n');
});

test('keeps asterisks and underscores in inline code in a heading', () => {
  assert.equal(clip('## Match `**/a/**` in `__init__`\n'), '**Match `**/a/**` in `__init__`**\n');
});

test('--quote prefixes every line, code included', () => {
  assert.equal(clip('# One\n\n```\n# a\n```\n', '--quote'), '> **One**\n>\n> ```\n> # a\n> ```\n');
});

test('refuses empty input and any unknown option, and leaves the clipboard alone', () => {
  const empty = runClip('\n', []);
  assert.match(empty.stderr, /nothing to copy/u);
  assert.equal(empty.clipboard, UNTOUCHED);
  const unknown = runClip('text', ['--quote', '--nope']);
  assert.match(unknown.stderr, /unknown option: --nope/u);
  assert.equal(unknown.clipboard, UNTOUCHED);
});
