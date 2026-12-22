#!/usr/bin/env node
// Close one run's agent-browser sessions, sqa-<run> and sqa-<run>-*, including any a subagent left open.
// Usage: cleanup.ts <run>

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { runSessions, sqaSessions } from './lib.ts';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const exec = promisify(execFile);

async function agentBrowser(args: string[]): Promise<string> {
  const { stdout } = await exec('agent-browser', args, { maxBuffer: 16 * 1024 * 1024 });
  return stdout.trim();
}

try {
  const [run] = process.argv.slice(2);
  const sessions = runSessions(sqaSessions(await agentBrowser(['session', 'list', '--json'])), run);
  const results = await Promise.allSettled(sessions.map(async (name) => agentBrowser(['--session', name, 'close'])));
  const failed = sessions.filter((_, index) => results[index].status === 'rejected');
  for (const name of sessions) console.log(`${failed.includes(name) ? 'failed' : 'closed'} ${name}`);
  if (sessions.length === 0) console.log(`no sqa-${run} sessions open`);
  if (failed.length > 0) process.exit(1);
} catch (error) {
  const x = error as { stderr?: string; message?: string };
  console.error(`cleanup.ts: ${(x.stderr || x.message || String(error)).trim().split('\n')[0]}`);
  process.exit(1);
}
