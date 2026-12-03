#!/usr/bin/env node
// Prints what /ship needs to start, as JSON: the branch and its base, the open PR for the branch
// (null when none), commits ahead of the base, uncommitted changes with a hold reason for any file
// that may hold a secret or sets rules for tools or agents, the PR template, and the watch deadline.
// Usage: context.ts [base-branch]

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { attempt, gh, git, parseStatus, pickBase, TEMPLATES, WATCH_DAYS } from './lib.ts';

interface ViewedPr {
  url: string;
  number: number;
  state: string;
  baseRefName: string;
  headRefOid: string;
  author: { login: string };
}

const root = await git(['rev-parse', '--show-toplevel']);
const branch = await git(['branch', '--show-current']);

const viewed = await attempt(
  async () =>
    JSON.parse(await gh(['pr', 'view', '--json', 'url,number,state,baseRefName,headRefOid,author'])) as ViewedPr,
);
const open = viewed?.state === 'OPEN' ? viewed : undefined;

const originHead = await attempt(async () => git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']));
const base = pickBase(process.argv[2], open?.baseRefName, originHead);
if (base === undefined) {
  console.error('context.ts: no base branch: name one, or set origin/HEAD (git remote set-head origin -a)');
  process.exit(1);
}

await attempt(async () => git(['fetch', '--quiet', 'origin', base]));
const ahead = Number((await attempt(async () => git(['rev-list', '--count', `origin/${base}..HEAD`]))) ?? 0);
const head = await git(['rev-parse', 'HEAD']);
const me = await attempt(async () => gh(['api', 'user', '--jq', '.login']));

console.log(
  JSON.stringify(
    {
      ahead,
      base,
      branch,
      changes: parseStatus(await git(['status', '--porcelain=v1', '-z', '-uall'], { raw: true })),
      closedPr: viewed && !open ? { state: viewed.state, url: viewed.url } : null,
      deadline: Math.floor(Date.now() / 1000) + WATCH_DAYS * 86_400,
      onBase: branch === base,
      pr: open
        ? {
            atHead: open.headRefOid === head,
            author: open.author.login,
            mine: me === undefined ? null : open.author.login === me,
            number: open.number,
            url: open.url,
          }
        : null,
      template: TEMPLATES.find((t) => existsSync(join(root, t))) ?? null,
    },
    null,
    2,
  ),
);
