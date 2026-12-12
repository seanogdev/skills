import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export interface Reply {
  // Every string here must appear among the call's arguments.
  match: string[];
  stdout?: string;
  stderr?: string;
  code?: number;
  delayMs?: number;
}

export interface Call {
  args: string[];
  end: number;
  start: number;
}

const SCRIPT = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const dir = path.dirname(process.argv[1]);
const args = process.argv.slice(2);
const replies = JSON.parse(fs.readFileSync(path.join(dir, 'replies.json'), 'utf8'));
const reply = replies.find((r) => r.match.every((m) => args.some((a) => a.includes(m)))) ?? { code: 99, stderr: 'fake gh: no reply for ' + args.join(' ') };
const start = Date.now();
setTimeout(() => {
  fs.appendFileSync(path.join(dir, 'calls.jsonl'), JSON.stringify({ args, end: Date.now(), start }) + '\\n');
  if (reply.stdout) process.stdout.write(reply.stdout);
  if (reply.stderr) process.stderr.write(reply.stderr);
  process.exitCode = reply.code ?? 0;
}, reply.delayMs ?? 0);
`;

// A gh on PATH that answers from canned replies and logs each call, so a test can count round trips.
export function fakeGh(replies: Reply[]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'fake-gh-'));
  writeFileSync(path.join(dir, 'replies.json'), JSON.stringify(replies));
  writeFileSync(path.join(dir, 'gh'), SCRIPT);
  chmodSync(path.join(dir, 'gh'), 0o755);
  return {
    calls(): Call[] {
      try {
        return readFileSync(path.join(dir, 'calls.jsonl'), 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line) as Call);
      } catch {
        return [];
      }
    },
    cleanup(): void {
      rmSync(dir, { force: true, recursive: true });
    },
    env: { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH ?? ''}` },
  };
}
