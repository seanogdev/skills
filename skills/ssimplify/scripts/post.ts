#!/usr/bin/env node
// Post an approved draft as one review on the PR that pr.json names, as fetch.ts or work.ts wrote it.
// Comments on lines outside the diff move into the review body, since GitHub rejects the whole review over one
// bad anchor.
// Usage: post.ts [--dry-run] [--approve] <pr.json> < draft.json   (--dry-run prints the review instead of posting it)

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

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

function die(message: string): never {
  return dieBase('post.ts', message);
}

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      approve: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      help: { short: 'h', type: 'boolean' },
    },
  });
  const [prPath] = positionals;
  if (prPath === undefined || values.help) {
    console.error('usage: post.ts [--dry-run] [--approve] <pr.json> < draft.json');
    process.exit(2);
  }

  const read = JSON.parse(readFileSync(prPath, 'utf8')) as { repo: string; number: number; headOid: string };
  const draft = JSON.parse(readFileSync(0, 'utf8')) as Draft;
  const errors = draftErrors(draft);
  if (errors.length > 0)
    die(`nothing posted. Fix these, then rerun:\n${errors.map((error) => `- ${error}`).join('\n')}`);

  const pull = `repos/${read.repo}/pulls/${read.number}`;
  const [head, listing] = await Promise.all([
    gh(['api', pull, '--jq', '.head.sha']),
    gh(['api', '--paginate', `${pull}/files`, '--jq', '.[] | {filename, patch} | tojson']),
  ]);
  if (head !== read.headOid) {
    die(
      `nothing posted: the PR moved from ${read.headOid} to ${head} since it was read. Review the new commits first.`,
    );
  }

  const files = new Map<string, Commentable>();
  for (const line of listing.split('\n').filter(Boolean)) {
    const f = JSON.parse(line) as { filename: string; patch: string | null };
    files.set(f.filename, commentableLines(f.patch));
  }

  const { inline, moved } = place(draft.comments, files);
  const payload = {
    ...reviewPayload(head, bodyWithMoved(draft.body, moved), inline),
    ...(values.approve && { event: 'APPROVE' }),
  };
  for (const c of moved) console.error(`moved  ${c.path}:${c.line} into the body: not a line in the diff`);
  if (values['dry-run']) {
    console.log(JSON.stringify(payload, undefined, 2));
    process.exit(0);
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'sreview-'));
  const input = path.join(dir, 'review.json');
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
} catch (error) {
  if (!(error instanceof DieError)) throw error;
  console.error(error.message);
  process.exit(2);
}
