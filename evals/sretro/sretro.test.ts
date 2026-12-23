/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { digest, prompt, rank, toCall } from '../../skills/sretro/scripts/lib.ts';
import type { Row } from '../../skills/sretro/scripts/lib.ts';

const SESSIONS = path.join(import.meta.dirname, '../../skills/sretro/scripts/sessions.ts');

function user(content: string, more: Partial<Row> = {}): Row {
  return { cwd: '/work/boats', message: { content }, timestamp: '2030-01-02T10:00:00Z', type: 'user', ...more };
}

function call(id: string, command: string, { failed = false, text = '' } = {}): Row[] {
  const usage = { cache_read_input_tokens: 900, input_tokens: 100 };
  return [
    {
      message: { content: [{ id, input: { command }, name: 'Bash', type: 'tool_use' }], id: `m${id}`, usage },
      timestamp: '2030-01-02T10:01:00Z',
      type: 'assistant',
    },
    {
      message: { content: [{ content: text, is_error: failed, tool_use_id: id, type: 'tool_result' }] },
      timestamp: '2030-01-02T10:02:00Z',
      type: 'user',
    },
  ];
}

test('prompt keeps what the person wrote and drops what the harness did', () => {
  const queued = { origin: { kind: 'human' }, prompt: 'use the other file', type: 'queued_command' };
  assert.equal(prompt(user('fix the rota')), 'fix the rota');
  assert.equal(prompt({ attachment: queued, type: 'attachment' }), 'use the other file');
  assert.equal(
    prompt(user('<command-name>/sretro</command-name>\n<command-args>last 3 days</command-args>')),
    '/sretro last 3 days',
  );
  assert.equal(prompt(user('Base directory for this skill', { isMeta: true })), undefined);
  assert.equal(prompt(user('This session is being continued', { isCompactSummary: true })), undefined);
  assert.equal(prompt(user('done', { origin: { kind: 'task-notification' } })), undefined);
  assert.equal(prompt(user('[Request interrupted by user]')), undefined);
});

test('prompt shortens what was pasted and keeps the words around it', () => {
  const paste = `<pasted_content id="1f">${'at line 1 '.repeat(500)}</pasted_content id="1f">`;
  const [said] = digest([user(`${paste}\n${paste}\n${paste}\n\nfind the cause`)], [], 0).prompts;
  assert.match(said, /\[Pasted: at line 1 .*\] find the cause$/u);
});

test('toCall groups shell commands by program and subcommand', () => {
  assert.equal(toCall('Bash', { command: 'cd /work && CI=1 git push -u origin x' }).key, 'Bash: git push');
  assert.equal(toCall('Bash', { command: '/usr/bin/grep -rn x' }).key, 'Bash: grep');
  assert.equal(toCall('Read', { file_path: 'a' }).key, 'Read');
});

test('digest counts a reply once, adds subagents and leaves out rows before the start', () => {
  const [ask, answer] = call('1', 'npm test', { failed: true, text: 'no such file' });
  const old = user('last week', { timestamp: '2029-12-01T10:00:00Z' });
  const session = digest(
    [old, user('run the tests'), ask, ask, answer],
    [
      { file: 'a.jsonl', log: call('2', 'gh pr create', { text: 'https://github.com/o/r/pull/7' }) },
      { file: 'b.jsonl', log: call('3', 'npm test', { failed: true }) },
      { file: 'c.jsonl', log: [old] },
    ],
    Date.parse('2030-01-01'),
  );
  assert.deepEqual(session.prompts, ['2030-01-02T10:00 run the tests']);
  assert.deepEqual([session.turns, session.read, session.peak, session.failures], [3, 3000, 1000, 1]);
  assert.deepEqual(session.subagents, [
    { failures: 0, file: 'a.jsonl' },
    { failures: 1, file: 'b.jsonl' },
  ]);
  assert.deepEqual([...session.pulls], ['https://github.com/o/r/pull/7']);
  assert.match(session.timeline.join('\n'), /\*\*Failed:\*\* `npm test` → no such file/u);
});

test('rank counts the sessions a group of calls came up in', () => {
  const twice = digest([...call('1', 'npm test', { failed: true }), ...call('2', 'npm test', { failed: true })], [], 0);
  const once = digest(call('3', 'npm test', { failed: true }), [], 0);
  const passing = digest(call('4', 'npm test'), [], 0);
  const [top] = rank([twice, once, passing], ({ error }) => Number(error !== undefined));
  assert.deepEqual([top.key, top.calls, top.sessions], ['Bash: npm test', 3, 2]);
});

// Runs sessions.ts on the logs given by path under one project folder.
function run(logs: Record<string, object[]>, ...args: string[]) {
  const home = mkdtempSync(path.join(tmpdir(), 'sretro-'));
  for (const [name, log] of Object.entries(logs)) {
    const file = path.join(home, '.claude/projects/-work-boats', `${name}.jsonl`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${log.map((row) => JSON.stringify(row)).join('\n')}\n{"half`);
  }
  const out = path.join(home, 'out');
  const summary = execFileSync(process.execPath, [SESSIONS, '--out', out, ...args], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: '', HOME: home },
  });
  return { out, summary };
}

const FIRST = user('first', { uuid: 'a' });
const HEADLESS = { ...user('graded'), entrypoint: 'sdk-cli' };

test('sessions.ts leaves out headless runs unless they are asked for', () => {
  const logs = { 'aaaaaaaa-1': [FIRST], 'cccccccc-1': [HEADLESS] };
  const { out, summary } = run(logs, '--since', '2020-01-01');
  assert.match(summary, /^1 sessions, .* 1 headless runs left out/u);
  assert.equal(existsSync(path.join(out, 'cccccccc.md')), false);
  assert.match(run(logs, '--session', 'cccc').summary, /^1 sessions/u);
});

test('sessions.ts counts what a resumed session copied once, subagents included', () => {
  const [ask, answer] = call('9', 'npm test', { failed: true });
  const agent = [
    { ...ask, uuid: 's0' },
    { ...answer, uuid: 's1' },
  ];
  const { out, summary } = run(
    {
      'aaaaaaaa-1': [FIRST],
      'aaaaaaaa-1/subagents/agent-x': agent,
      'bbbbbbbb-1': [FIRST, user('second', { uuid: 'b' })],
      'bbbbbbbb-1/subagents/agent-x': agent,
    },
    '--since',
    '2020-01-01',
  );
  assert.equal(readFileSync(path.join(out, 'prompts.md'), 'utf8').match(/first/gu)?.length, 1);
  assert.match(summary, /Bash: npm test: 1 in 1 sessions/u);
});

test('sessions.ts narrows by project and by the skills a session used, not the ones it lists', () => {
  const listing = { attachment: { content: 'sqa: test it', type: 'skill_listing' }, type: 'attachment' };
  const logs = {
    'aaaaaaaa-1': [listing, user('first')],
    'bbbbbbbb-1': [listing, user('<command-name>/sqa</command-name>')],
    'cccccccc-1': [user('<command-name>/tools:sqa</command-name>')],
  };
  const { out, summary } = run(logs, '--since', '2020-01-01', '--skill', 'sqa');
  assert.match(summary, /^2 sessions/u);
  assert.equal(existsSync(path.join(out, 'aaaaaaaa.md')), false);
  assert.match(run(logs, '--since', '2020-01-01', '--project', 'kilns').summary, /^0 sessions/u);
});
