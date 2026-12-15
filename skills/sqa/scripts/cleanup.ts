#!/usr/bin/env node
// Close every agent-browser session whose name starts with sqa-, including any a subagent left open.
// Usage: cleanup.ts

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { sqaSessions } from './lib.ts';

// eslint-disable-next-line typescript/strict-void-return -- promisify resolves execFile's callback overload
const run = promisify(execFile);

async function agentBrowser(args: string[]): Promise<string> {
  const { stdout } = await run('agent-browser', args, { maxBuffer: 16 * 1024 * 1024 });
  return stdout.trim();
}

try {
  const sessions = sqaSessions(await agentBrowser(['session', 'list', '--json']));
  const results = await Promise.allSettled(sessions.map(async (name) => agentBrowser(['--session', name, 'close'])));
  const failed = sessions.filter((_, index) => results[index].status === 'rejected');
  for (const name of sessions) console.log(`${failed.includes(name) ? 'failed' : 'closed'} ${name}`);
  if (sessions.length === 0) console.log('no sqa- sessions open');
  if (failed.length > 0) process.exit(1);
} catch (error) {
  const x = error as { stderr?: string; message?: string };
  console.error(`cleanup.ts: ${(x.stderr || x.message || String(error)).trim().split('\n')[0]}`);
  process.exit(1);
}
