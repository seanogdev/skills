#!/usr/bin/env node
// Pushes the branch without force, opens a PR against the base when the branch has no open one,
// and waits until GitHub shows the PR at the local HEAD. Prints {url, created} as JSON.
// Usage: publish.ts <base-branch> [--title <title> --body-file <file>]
// The title and body file are needed only when there is no open PR.

import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { attempt, errText, gh, git } from './lib.ts';

function die(msg: string): never {
  console.error(`publish.ts: ${msg}`);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'body-file': { type: 'string' }, title: { type: 'string' } },
});
const base = positionals[0]?.replace(/^origin\//, '');
if (!base) die('usage: publish.ts <base-branch> [--title <title> --body-file <file>]');

const branch = await git(['branch', '--show-current']);
if (branch === '' || branch === base) die(`push from a branch other than ${base || 'the base'}`);

try {
  await git(['push', '--quiet', '-u', 'origin', 'HEAD']);
} catch (error) {
  die(`push failed: ${errText(error)}`);
}

async function openPr(): Promise<{ url: string; headRefOid: string } | undefined> {
  const pr = await attempt(
    async () =>
      JSON.parse(await gh(['pr', 'view', branch, '--json', 'url,state,headRefOid'])) as {
        url: string;
        state: string;
        headRefOid: string;
      },
  );
  return pr?.state === 'OPEN' ? pr : undefined;
}

let created = false;
if ((await openPr()) === undefined) {
  if (!values.title || !values['body-file']) die('no open PR: give --title and --body-file');
  try {
    await gh([
      'pr',
      'create',
      '--base',
      base,
      '--head',
      branch,
      '--title',
      values.title,
      '--body-file',
      values['body-file'],
    ]);
  } catch (error) {
    die(`gh pr create failed: ${errText(error)}`);
  }
  created = true;
}

const head = await git(['rev-parse', 'HEAD']);
for (let i = 0; i < 15; i++) {
  const pr = await openPr();
  if (pr?.headRefOid === head) {
    console.log(JSON.stringify({ created, url: pr.url }));
    process.exit(0);
  }
  await sleep(2000);
}
die(`GitHub does not show the PR at ${head} after 30 seconds`);
