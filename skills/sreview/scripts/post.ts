#!/usr/bin/env node
// Post an approved draft as one COMMENT review on the PR fetch.ts read. Comments on lines outside the
// diff move into the review body, since GitHub rejects the whole review over one bad anchor.
// Usage: post.ts [--dry-run] <fetch.json> < draft.json   (--dry-run prints the review instead of posting it)

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  bodyWithMoved,
  commentableLines,
  die as dieBase,
  DieError,
  draftErrors,
  errText,
  gh,
  place,
  reviewPayload,
} from './lib.ts';
import type { Commentable, Draft } from './lib.ts';

function die(msg: string): never {
  return dieBase('post.ts', msg);
}

try {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const [fetchPath] = args.filter((a) => a !== '--dry-run');
  if (fetchPath === undefined || fetchPath === '-h' || fetchPath === '--help') {
    console.error('usage: post.ts [--dry-run] <fetch.json> < draft.json');
    process.exit(2);
  }

  const fetched = JSON.parse(readFileSync(fetchPath, 'utf8')) as { repo: string; number: number; headOid: string };
  const draft = JSON.parse(readFileSync(0, 'utf8')) as Draft;
  const errors = draftErrors(draft);
  if (errors.length > 0) die(`nothing posted. Fix these, then rerun:\n${errors.map((e) => `- ${e}`).join('\n')}`);

  const pull = `repos/${fetched.repo}/pulls/${fetched.number}`;
  const head = await gh(['api', pull, '--jq', '.head.sha']);
  if (head !== fetched.headOid) {
    die(
      `nothing posted: the PR moved from ${fetched.headOid} to ${head} since fetch.ts read it. Review the new commits first.`,
    );
  }

  const files = new Map<string, Commentable>();
  const listing = await gh(['api', '--paginate', `${pull}/files`, '--jq', '.[] | {filename, patch} | tojson']);
  for (const line of listing.split('\n').filter(Boolean)) {
    const f = JSON.parse(line) as { filename: string; patch?: string };
    files.set(f.filename, commentableLines(f.patch));
  }

  const { inline, moved } = place(draft.comments, files);
  const payload = reviewPayload(head, bodyWithMoved(draft.body, moved), inline);
  if (dryRun) {
    console.log(JSON.stringify(payload, undefined, 2));
    for (const c of moved) console.error(`moves  ${c.path}:${c.line} into the body (not a line in the diff)`);
    process.exit(0);
  }
  const dir = mkdtempSync(join(tmpdir(), 'sreview-'));
  const input = join(dir, 'review.json');
  writeFileSync(input, JSON.stringify(payload));
  let posted: string;
  try {
    posted = await gh(['api', `${pull}/reviews`, '--input', input, '--jq', '.html_url']);
  } catch (error) {
    die(`nothing posted: ${errText(error)}`);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
  console.log(`posted ${posted}: ${inline.length} inline, ${moved.length} moved into the body`);
  for (const c of moved) console.log(`moved  ${c.path}:${c.line} (not a line in the diff)`);
} catch (error) {
  if (!(error instanceof DieError)) throw error;
  console.error(error.message);
  process.exit(2);
}
