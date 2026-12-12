#!/usr/bin/env node
// Post the replies, votes, resolves and hides for one pass of decisions on a PR.
// Usage: post.ts <fetch.json> < decisions.json

import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import {
  blocked,
  commitLink,
  errText,
  gh,
  hidesNewComment,
  planActions,
  pool,
  rounds,
  unanswered,
  validateDecisions,
} from './lib.ts';
import type { Action, Decision, Fetched } from './lib.ts';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

// GitHub asks for writes to go out serially and rate-limits bursts, so keep only a few in flight.
const WRITES_AT_ONCE = 4;

const MINIMIZE =
  'mutation($id:ID!){minimizeComment(input:{subjectId:$id,classifier:RESOLVED}){minimizedComment{isMinimized}}}';
const RESOLVE = 'mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{isResolved}}}';
const REACT = 'mutation($id:ID!,$c:ReactionContent!){addReaction(input:{subjectId:$id,content:$c}){reaction{content}}}';

async function postBody(endpoint: string, body: string): Promise<string> {
  const dir = mkdtempSync(path.join(tmpdir(), 'address-pr-'));
  const input = path.join(dir, 'body.md');
  writeFileSync(input, body);
  try {
    return await gh(['api', endpoint, '-F', `body=@${input}`, '--jq', '.node_id']);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

async function git(args: string[]): Promise<string> {
  const { stdout } = await run('git', args);
  return stdout.trim();
}

async function links(
  fetched: Fetched,
  decisions: Decision[],
): Promise<{ links: Map<string, string>; errors: string[] }> {
  const commits = [...new Set(decisions.flatMap((decision) => (decision.commit ? [decision.commit] : [])))];
  const results = await Promise.all(
    commits.map(async (commit): Promise<{ commit: string; errors: string[]; link?: string }> => {
      try {
        const shas = await git(['log', '-1', '--format=%h %H', commit]);
        const [short, full] = shas.split(' ');
        const onRemote = (await git(['branch', '-r', '--contains', full])) !== '';
        return {
          commit,
          errors: onRemote ? [] : [`commit ${commit} is not on any remote branch: push it first`],
          link: commitLink(fetched.repo, short, full),
        };
      } catch (error) {
        return { commit, errors: [`commit ${commit}: ${errText(error)}`] };
      }
    }),
  );
  const out = new Map<string, string>();
  for (const r of results) if (r.link !== undefined) out.set(r.commit, r.link);
  return { errors: results.flatMap((result) => result.errors), links: out };
}

async function act(fetched: Fetched, action: Action): Promise<string> {
  switch (action.kind) {
    case 'thread-reply': {
      return postBody(
        `repos/${fetched.repo}/pulls/${fetched.number}/comments/${action.databaseId}/replies`,
        action.body,
      );
    }
    case 'comment': {
      return postBody(`repos/${fetched.repo}/issues/${fetched.number}/comments`, action.body);
    }
    case 'vote': {
      return gh(['api', 'graphql', '-f', `query=${REACT}`, '-f', `id=${action.subject}`, '-f', `c=${action.content}`]);
    }
    case 'resolve': {
      return gh(['api', 'graphql', '-f', `query=${RESOLVE}`, '-f', `id=${action.id}`]);
    }
    case 'hide': {
      return gh(['api', 'graphql', '-f', `query=${MINIMIZE}`, '-f', `id=${action.id}`]);
    }
    default: {
      const unknown: never = action;
      throw new Error(`unknown action: ${JSON.stringify(unknown)}`);
    }
  }
}

function name(action: Action): string {
  if (action.kind === 'comment') return `comment  ${action.answers.length} answered`;
  if (action.kind === 'vote') return `vote     ${action.id} ${action.content}`;
  return `${action.kind.padEnd(8)} ${action.id}`;
}

const [fetchPath] = process.argv.slice(2);
if (fetchPath === undefined || fetchPath === '-h' || fetchPath === '--help') {
  console.error('usage: post.ts <fetch.json> < decisions.json');
  process.exit(2);
}

const fetched = JSON.parse(readFileSync(fetchPath, 'utf8')) as Fetched;
const decisions = JSON.parse(readFileSync(0, 'utf8')) as Decision[];

const errors = validateDecisions(fetched, decisions);
const linked = errors.length === 0 ? await links(fetched, decisions) : { errors: [], links: new Map() };
errors.push(...linked.errors);
if (errors.length > 0) {
  console.error(`post.ts: nothing posted. Fix these, then rerun:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exit(1);
}

const actions = planActions(fetched, decisions, linked.links);
const done = new Set<Action>();
const failed: Action[] = [];
let reply: { id: string; action: Extract<Action, { kind: 'comment' }> } | undefined;
async function write(action: Action, skip: ReturnType<typeof unanswered>): Promise<void> {
  if (blocked(action, skip)) {
    console.log(`skipped ${name(action)}: its reply failed`);
    failed.push(action);
    return;
  }
  try {
    const created = await act(fetched, action);
    if (action.kind === 'comment' && created) reply = { action, id: created };
    done.add(action);
    console.log(`ok      ${name(action)}`);
  } catch (error) {
    failed.push(action);
    console.log(`failed  ${name(action)}: ${errText(error)}`);
  }
}
for (const round of rounds(actions)) {
  const skip = unanswered(failed);
  // eslint-disable-next-line no-await-in-loop -- each round needs the one before it done: nothing closes an item whose reply failed
  await pool(round, WRITES_AT_ONCE, async (action) => write(action, skip));
}
if (
  reply &&
  hidesNewComment(
    reply.action,
    actions.filter((action) => done.has(action)),
  )
) {
  try {
    await gh(['api', 'graphql', '-f', `query=${MINIMIZE}`, '-f', `id=${reply.id}`]);
    console.log(`ok      hide     ${reply.id} (this pass's reply: nothing it answers is open)`);
  } catch (error) {
    console.log(`failed  hide     ${reply.id}: ${errText(error)}`);
    done.delete(reply.action);
  }
}
process.exit(done.size === actions.length ? 0 : 1);
