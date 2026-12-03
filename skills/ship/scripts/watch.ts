#!/usr/bin/env node
// Prints one line and exits when the PR changes: merged, closed, a check fails, a comment or
// review lands, the head moves, it starts or stops conflicting, or the deadline passes.
// Usage: watch.ts <pr-url> <until-epoch-seconds> [interval-seconds]

import { setTimeout as sleep } from 'node:timers/promises';

import { errText, gh, parsePrUrl, QUERY, step, toSnapshot } from './lib.ts';
import type { GqlPr, PrRef, Snapshot } from './lib.ts';

const [url = '', untilArg = '', intervalArg = '60'] = process.argv.slice(2);
const pr = parsePrUrl(url);
const until = Number(untilArg) * 1000;
const interval = Number(intervalArg) * 1000;

if (pr === undefined || !Number.isFinite(until) || untilArg === '' || !(interval > 0)) {
  console.log('error: usage: watch.ts <pr-url> <until-epoch-seconds> [interval-seconds]');
  process.exit(2);
}

async function snapshot(ref: PrRef): Promise<Snapshot> {
  const out = await gh([
    'api',
    'graphql',
    '-f',
    `query=${QUERY}`,
    '-F',
    `o=${ref.owner}`,
    '-F',
    `r=${ref.repo}`,
    '-F',
    `n=${ref.number}`,
  ]);
  const res = JSON.parse(out) as { data: { repository: { pullRequest: GqlPr } } };
  return toSnapshot(res.data.repository.pullRequest);
}

let baseline: Snapshot | undefined;
let failures = 0;

for (;;) {
  if (Date.now() >= until) {
    console.log('deadline: the watch time is over');
    process.exit(0);
  }

  let now: Snapshot | undefined;
  try {
    now = await snapshot(pr);
    failures = 0;
  } catch (error) {
    failures += 1;
    if (failures >= 10) {
      console.log(`error: gh failed 10 times in a row: ${errText(error)}`);
      process.exit(1);
    }
  }

  if (now !== undefined) {
    const next = step(baseline, now);
    if ('exit' in next) {
      console.log(next.exit);
      process.exit(0);
    }
    baseline = next.baseline;
  }

  await sleep(interval);
}
