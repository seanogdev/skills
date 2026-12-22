#!/usr/bin/env node
// Copy prose to the clipboard as chat-friendly markdown.
// Flattens markdown headings to bold. With --quote, also prefixes every line with "> ".
// Usage: clip.ts [--quote] < message.md

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function die(message: string): never {
  console.error(`clip.ts: ${message}`);
  process.exit(2);
}

const args = process.argv.slice(2);
const unknown = args.find((arg) => arg !== '--quote');
if (unknown !== undefined) die(`unknown option: ${unknown}`);

// The heading becomes bold as a whole, so bold inside it would double the markers.
function unbold(heading: string): string {
  return heading
    .split(/(?<code>`+[^`]+`+)/u)
    .map((part, i) => (i % 2 === 1 ? part : part.replaceAll(/(?<mark>\*\*|__)(?<bold>.+?)\k<mark>/gu, '$<bold>')))
    .join('');
}

function flattenHeadings(markdown: string): string {
  let fence: string | undefined;
  return markdown
    .split('\n')
    .map((line) => {
      const run = /^\s*(?<run>`{3,}(?!.*`)|~{3,})/u.exec(line)?.groups?.run;
      if (fence !== undefined) {
        if (run?.startsWith(fence) === true && line.trim() === run) fence = undefined;
        return line;
      }
      if (run !== undefined) {
        fence = run;
        return line;
      }
      return line.replace(/^#{1,6}\s+(?<heading>.*)$/mu, (_, heading: string) => `**${unbold(heading)}**`);
    })
    .join('\n');
}

const input = readFileSync(0, 'utf8');
if (input.trim() === '') die('nothing to copy: stdin is empty');
let text = flattenHeadings(input);
if (args.includes('--quote')) {
  const lines = text.split('\n');
  const trailing = lines.at(-1) === '' ? lines.pop() : undefined;
  text = lines.map((line) => (line === '' ? '>' : `> ${line}`)).join('\n');
  if (trailing !== undefined) text += '\n';
}

try {
  execFileSync('pbcopy', { input: text });
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  die(code === 'ENOENT' ? 'pbcopy is required (macOS only)' : message);
}
