#!/usr/bin/env node
// Wait for the checks on a PR's head, then list each failing one with its run and job, and how the same
// workflow ran on the base. Progress goes to stderr, the result to stdout as JSON.
// Usage: checks.ts [PR] [--no-wait | --timeout <minutes>]   (PR: number, url or branch; defaults to the current branch's PR)
// --no-wait: read the checks once, and list the failing ones even while others are pending.

import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { checksState, die as dieBase, DieError, errText, gh, isFailing, jobOf } from './lib.ts';
import type { Check } from './lib.ts';

const POLL_MS = 30_000;
// Right after a push GitHub reports no checks for a while, before the runs register.
const NO_CHECKS_GRACE_MS = 120_000;

function die(message: string): never {
  return dieBase('checks.ts', message);
}

async function read(url: string): Promise<Check[]> {
  try {
    return JSON.parse(await gh(['pr', 'checks', url, '--json', 'name,bucket,link,workflow'])) as Check[];
  } catch (error) {
    // gh exits non-zero while a check is pending or failing, with the JSON still on stdout.
    const out = (error as { stdout?: string }).stdout?.trim();
    if (out?.startsWith('[')) return JSON.parse(out) as Check[];
    if (/no checks reported/u.test(errText(error))) return [];
    throw error;
  }
}

async function baseRuns(repo: string, base: string, workflow: string) {
  try {
    const out = await gh([
      'run',
      'list',
      '--repo',
      repo,
      '--branch',
      base,
      '--workflow',
      workflow,
      '--limit',
      '5',
      '--json',
      'conclusion,url',
    ]);
    return JSON.parse(out) as { conclusion: string; url: string }[];
  } catch (error) {
    return { error: errText(error) };
  }
}

function minutes(ms: number): string {
  return `${Math.round(ms / 60_000)}m`;
}

try {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        help: { short: 'h', type: 'boolean' },
        'no-wait': { type: 'boolean' },
        timeout: { type: 'string' },
      },
    });
  } catch (error) {
    die((error as Error).message);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log('Usage: checks.ts [PR] [--no-wait | --timeout <minutes>]');
    process.exit(0);
  }
  const timeoutMs = Number(values.timeout ?? 60) * 60_000;
  if (!(timeoutMs > 0)) die('--timeout takes a number of minutes');
  const [arg] = positionals;

  let pr: { url: string; baseRefName: string; headRefOid: string };
  try {
    pr = JSON.parse(
      await gh(['pr', 'view', ...(arg ? [arg] : []), '--json', 'url,baseRefName,headRefOid']),
    ) as typeof pr;
  } catch (error) {
    die(`no PR for ${arg ? `'${arg}'` : 'this branch'}: ${errText(error)}`);
  }

  const start = Date.now();
  let checks: Check[] = [];
  for (;;) {
    // eslint-disable-next-line no-await-in-loop -- polling: each read waits on the sleep before it
    checks = await read(pr.url);
    const state = checksState(checks);
    const elapsed = Date.now() - start;
    if (state === 'failed' || state === 'passed') break;
    if (state === 'none' && elapsed >= NO_CHECKS_GRACE_MS) break;
    if (values['no-wait'] || elapsed >= timeoutMs) break;
    const pending = checks.filter((check) => check.bucket === 'pending').length;
    console.error(
      state === 'none'
        ? `checks.ts: no checks reported yet, ${minutes(elapsed)} elapsed`
        : `checks.ts: ${pending} of ${checks.length} checks pending, ${minutes(elapsed)} elapsed, at most ${minutes(timeoutMs - elapsed)} left`,
    );
    // eslint-disable-next-line no-await-in-loop -- polling: sleep between reads of the checks
    await setTimeout(POLL_MS);
  }

  // host/owner/repo, so the base runs come from the PR's repo and not the one in the working directory.
  const repo = pr.url.split('/').slice(2, 5).join('/');
  const failingChecks = checks.filter((check) => isFailing(check));
  const workflows = [...new Set(failingChecks.map((check) => check.workflow).filter(Boolean))];
  const runs = new Map(
    await Promise.all(
      workflows.map(async (workflow) => [workflow, await baseRuns(repo, pr.baseRefName, workflow)] as const),
    ),
  );
  const failing = failingChecks.map((check) => {
    const { jobId, runId } = jobOf(check.link);
    return {
      base: runs.get(check.workflow) ?? [],
      bucket: check.bucket,
      jobId,
      name: check.name,
      runId,
      url: check.link,
      workflow: check.workflow,
    };
  });

  console.log(
    JSON.stringify(
      {
        base: pr.baseRefName,
        failing,
        head: pr.headRefOid,
        pending: checks.filter((check) => check.bucket === 'pending').map((check) => check.name),
        pr: pr.url,
        state: checksState(checks),
      },
      undefined,
      2,
    ),
  );
} catch (error) {
  if (!(error instanceof DieError)) throw error;
  console.error(error.message);
  process.exit(2);
}
