#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parseJudgment, tally } from './lib.ts';
import type { Item, Judgment } from './lib.ts';

const [dir] = process.argv.slice(2);
if (!dir || dir === '-h' || dir === '--help') {
  console.log('Tally the judge-N.jsonl files in a collect.ts run directory.\nUsage: tally.ts DIR');
  process.exit(dir ? 0 : 2);
}

const items = JSON.parse(readFileSync(path.join(dir, 'items.json'), 'utf8')) as Item[];
const judgments: Judgment[] = [];
const problems: string[] = [];
for (const file of readdirSync(dir).filter((name) => /^judge-\d+\.jsonl$/u.test(name))) {
  for (const line of readFileSync(path.join(dir, file), 'utf8').split('\n')) {
    if (line.trim()) {
      const j = parseJudgment(line);
      if (typeof j === 'string') problems.push(`${file}: ${j}`);
      else judgments.push(j);
    }
  }
}

const t = tally(items, judgments);
problems.push(
  ...t.missing.map((url) => `not judged: ${url}`),
  ...t.extra.map((url) => `judged but not collected: ${url}`),
);
if (problems.length > 0)
  console.log(`PROBLEMS (fix before reading the rates)\n${problems.map((problem) => `- ${problem}`).join('\n')}\n`);

console.log(`SILENT (no later response, not judged): ${t.silent}\n\nOUTCOME × RESPONSE (judged items)`);
for (const [outcome, responses] of Object.entries(t.byOutcome)) {
  console.log(
    `- ${outcome}: ${Object.entries(responses)
      .map(([r, n]) => `${r} ${n}`)
      .join(', ')}`,
  );
}
console.log('\nCAUSES (pushback, reraised or reverted)');
for (const c of t.causes) {
  console.log(`\n${c.cause}: ${c.count} across ${c.prs} PRs, ${c.reviewers} reviewers`);
  for (const r of c.reasons) console.log(`  - ${r}`);
}
