#!/usr/bin/env node
// Digest Claude Code session logs: a file per session, one with every prompt, and a summary on stdout.
import { existsSync, globSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { digest, oneLine, rank, rows, sum } from './lib.ts';
import type { Digest, Row } from './lib.ts';

const USAGE = `usage: sessions.ts --out <dir> (--days <n> | --since <date> | --session <id>...)
  [--project <part of its folder's path>]... [--skill <name>]... [--match <regex in its log>]... [--headless]`;

const { values } = parseArgs({
  options: {
    days: { type: 'string' },
    headless: { type: 'boolean' },
    match: { default: [], multiple: true, type: 'string' },
    out: { type: 'string' },
    project: { default: [], multiple: true, type: 'string' },
    session: { default: [], multiple: true, type: 'string' },
    since: { type: 'string' },
    skill: { default: [], multiple: true, type: 'string' },
  },
});

function die(message: string): never {
  console.error(message);
  process.exit(2);
}

function start(): number {
  if (values.since !== undefined) return Date.parse(values.since);
  if (values.days !== undefined) return Date.now() - Number(values.days) * 86_400_000;
  return values.session.length > 0 ? 0 : die(USAGE);
}

const since = start();
if (Number.isNaN(since)) die(`--days takes a number and --since a date\n${USAGE}`);
const out = values.out ?? die(USAGE);
const matches = values.match.map((pattern) => new RegExp(pattern, 'u'));

// Every profile's logs. Two profiles can link to one folder.
const projects = new Set(
  [process.env.CLAUDE_CONFIG_DIR ?? '', ...globSync(path.join(homedir(), '.claude*'))]
    .map((profile) => path.join(profile, 'projects'))
    .filter((folder) => path.isAbsolute(folder) && existsSync(folder))
    .map((folder) => realpathSync(folder)),
);
const files = [...projects]
  .flatMap((folder) => globSync('*/*.jsonl', { cwd: folder }).map((name) => path.join(folder, name)))
  .filter((file) => values.session.length === 0 || values.session.some((id) => path.basename(file).startsWith(id)))
  .map((file) => ({ file, modified: statSync(file).mtimeMs }))
  .filter(({ modified }) => modified >= since)
  .toSorted((a, b) => a.modified - b.modified);

// A resumed session starts with a copy of the rows it continues, so the older log keeps them.
const seen = new Set<string>();
function unseen(row: Row): boolean {
  if (row.uuid === undefined) return true;
  const isNew = !seen.has(row.uuid);
  seen.add(row.uuid);
  return isNew;
}

// A plugin's skill is logged as `plugin:skill`.
function usedWanted(skills: Set<string>): boolean {
  return (
    values.skill.length === 0 ||
    [...skills].some((used) => values.skill.some((name) => used === name || used.endsWith(`:${name}`)))
  );
}

let headless = 0;
function read(file: string): (Digest & { file: string; id: string })[] {
  const raw = readFileSync(file, 'utf8');
  // Checked before parsing, since headless runs can outnumber the rest a hundred to one.
  if (values.headless !== true && values.session.length === 0 && raw.includes('"entrypoint":"sdk')) {
    headless += 1;
    return [];
  }
  const parsed = rows(raw);
  const cwd = parsed.find((row) => row.cwd !== undefined)?.cwd ?? '';
  const wanted =
    matches.every((pattern) => pattern.test(raw)) &&
    (values.project.length === 0 || values.project.some((part) => cwd.includes(part)));
  if (!wanted) return [];
  const log = parsed.filter((row) => unseen(row));
  const agents = globSync(path.join(file.slice(0, -'.jsonl'.length), 'subagents/**/*.jsonl')).map((agent) => ({
    file: agent,
    log: rows(readFileSync(agent, 'utf8')).filter((row) => unseen(row)),
  }));
  const session = digest(log, agents, since);
  return session.turns + session.prompts.length > 0
    ? [{ ...session, file, id: path.basename(file, '.jsonl').slice(0, 8) }]
    : [];
}

const sessions = files
  .flatMap(({ file }) => read(file))
  .filter((session) => usedWanted(session.skills))
  .toSorted((a, b) => b.read - a.read);

function list(items: Set<string>): string {
  return [...items].join(', ') || 'none';
}

function millions(tokens: number): string {
  return `${(tokens / 1e6).toFixed(1)}M`;
}

mkdirSync(out, { recursive: true });
for (const session of sessions) {
  writeFileSync(
    path.join(out, `${session.id}.md`),
    `# ${session.title} (${session.id})

Log: ${session.file}
Folder: ${session.cwd}, branch ${session.branch}
When: ${session.start} to ${session.end} UTC
Skills: ${list(session.skills)}
Pull requests opened: ${list(session.pulls)}
Subagents: ${session.subagents.length}${session.subagents.map(({ failures, file }) => `\n- ${file}, ${failures} failures`).join('')}

${session.timeline.join('\n\n')}
`,
  );
}
const prompts = sessions
  .filter((session) => session.prompts.length > 0)
  .map(
    (session) =>
      `## ${session.title} (${session.id}), ${session.cwd}\n\n${session.prompts.map((said) => `- ${said}\n`).join('')}`,
  )
  .join('\n');
writeFileSync(path.join(out, 'prompts.md'), prompts);

console.log(`${sessions.length} sessions, ${millions(sum(sessions.map((each) => each.read)))} tokens read. ${headless} headless runs left out.
A digest of each: ${out}/<session>.md. Every prompt: ${out}/prompts.md, ${Math.round(prompts.length / 1000)}k characters

| Session | Title | Folder | Last active (UTC) | Prompts | Turns | Tokens read | Peak context | Subagents | Failures | Subagent failures | Skills |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`);
for (const session of sessions) {
  const cells = [
    session.id,
    oneLine(session.title, 60).replaceAll('|', '/'),
    path.basename(session.cwd),
    session.end,
    session.prompts.length,
    session.turns,
    millions(session.read),
    `${Math.round(session.peak / 1000)}k`,
    session.subagents.length,
    session.failures,
    sum(session.subagents.map((agent) => agent.failures)),
    list(session.skills),
  ];
  console.log(`| ${cells.join(' | ')} |`);
}
console.log('\nFailed most often:');
for (const { calls, example, key, sessions: count } of rank(sessions, ({ error }) => Number(error !== undefined))) {
  console.log(
    `- ${key}: ${calls} in ${count} sessions, such as \`${example.shown}\` → ${oneLine(example.error ?? '', 160)}`,
  );
}
console.log('\nReturned the most text:');
for (const { calls, key, sessions: count, total } of rank(sessions, (outcome) => outcome.size)) {
  console.log(`- ${key}: ${Math.round(total / 1000)}k characters over ${calls} calls in ${count} sessions`);
}
