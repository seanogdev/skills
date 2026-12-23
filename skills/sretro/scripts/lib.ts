import path from 'node:path';

interface Block {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  is_error?: boolean;
  content?: unknown;
}

interface Usage {
  input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

interface Origin {
  kind?: string;
}

export interface Row {
  type?: string;
  uuid?: string;
  timestamp?: string;
  isMeta?: boolean;
  isCompactSummary?: boolean;
  cwd?: string;
  gitBranch?: string;
  origin?: Origin;
  aiTitle?: string;
  agentName?: string;
  attachment?: { type?: string; prompt?: unknown; origin?: Origin };
  message?: { id?: string; content?: string | Block[]; usage?: Usage };
}

// `key` groups calls that do the same thing, `shown` is this one.
interface Call {
  key: string;
  shown: string;
}

interface Result extends Call {
  failed: boolean;
  row: Row;
  text: string;
}

// What a digest keeps of a result, since a month of full results fills the heap.
export interface Outcome extends Call {
  error?: string;
  size: number;
}

interface Agent {
  file: string;
  log: Row[];
}

export interface Digest {
  title: string;
  cwd: string;
  branch: string;
  start: string;
  end: string;
  prompts: string[];
  skills: Set<string>;
  pulls: Set<string>;
  outcomes: Outcome[];
  timeline: string[];
  turns: number;
  read: number;
  peak: number;
  failures: number;
  subagents: { failures: number; file: string }[];
}

function cut(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length)}… [${value.length - length} more]` : value;
}

export function oneLine(value: string, length: number): string {
  return cut(value.replaceAll(/\s+/gu, ' ').trim(), length);
}

export function sum(numbers: number[]): number {
  let total = 0;
  for (const number of numbers) total += number;
  return total;
}

function parse(line: string): Row[] {
  try {
    return [JSON.parse(line) as Row];
  } catch {
    // The last line of a running session can be half written.
    return [];
  }
}

function minute(row?: Row): string {
  return row?.timestamp?.slice(0, 16) ?? '';
}

export function rows(raw: string): Row[] {
  return raw.split('\n').flatMap((line) => parse(line));
}

function asText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return (content as Block[])
    .filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('\n')
    .trim();
}

function blocks(row: Row): Block[] {
  const content = row.message?.content ?? [];
  return typeof content === 'string' ? [{ text: content, type: 'text' }] : content;
}

// Shortened here so that a long paste doesn't push the person's own words past a later cut.
function shortenPastes(text: string): string {
  return text.replaceAll(
    /<pasted_content id="(?<id>[^"]*)">(?<pasted>.*?)<\/pasted_content id="\k<id>">/gsu,
    (_match, _id, pasted: string) => `[Pasted: ${oneLine(pasted, 60)}]`,
  );
}

function typed(raw: string): string | undefined {
  const text = shortenPastes(raw);
  const command = /<command-name>(?<name>.*?)<\/command-name>/su.exec(text)?.groups?.name;
  if (command !== undefined) {
    return `${command} ${/<command-args>(?<args>.*?)<\/command-args>/su.exec(text)?.groups?.args ?? ''}`.trim();
  }
  return text === '' || /^(?:<|\[Request interrupted)/u.test(text) ? undefined : text;
}

function isHarness(row: Row): boolean {
  return row.isMeta === true || row.isCompactSummary === true || (row.origin?.kind ?? 'human') !== 'human';
}

// What the person wrote. The harness puts its own text in user messages too.
export function prompt(row: Row): string | undefined {
  const { attachment } = row;
  // A message sent while the agent was working.
  if (attachment?.type === 'queued_command' && attachment.origin?.kind === 'human') {
    return typed(asText(attachment.prompt));
  }
  return row.type === 'user' && !isHarness(row) ? typed(asText(row.message?.content)) : undefined;
}

export function toCall(name: string, input: Record<string, unknown> = {}): Call {
  const { command } = input;
  if (typeof command !== 'string') return { key: name, shown: `${name} ${oneLine(JSON.stringify(input), 200)}` };
  const [program, next] = command
    .replace(/^(?:\s*(?:cd\s[^\n;&]*(?:&&|;|\n)|\w+=\S*\s))+/u, '')
    .trim()
    .split(/\s+/u);
  const subcommand = next !== undefined && /^[a-z][\w:-]*$/u.test(next) ? ` ${next}` : '';
  return { key: `${name}: ${path.basename(program)}${subcommand}`, shown: oneLine(command, 200) };
}

function results(log: Row[]): Result[] {
  const calls = new Map<string, Call>();
  return log.flatMap((row) =>
    blocks(row).flatMap((block) => {
      if (block.type === 'tool_use') calls.set(block.id ?? '', toCall(block.name ?? '', block.input));
      const call = block.type === 'tool_result' ? calls.get(block.tool_use_id ?? '') : undefined;
      return call ? [{ ...call, failed: block.is_error === true, row, text: asText(block.content) }] : [];
    }),
  );
}

function usage(log: Row[]): { turns: number; read: number; peak: number } {
  // Each block of one reply is its own row and repeats the reply's usage.
  const replies = new Map(log.flatMap(({ message }) => (message?.usage ? [[message.id, message.usage]] : [])));
  const sizes = [...replies.values()].map(
    (each) => (each.input_tokens ?? 0) + (each.cache_creation_input_tokens ?? 0) + (each.cache_read_input_tokens ?? 0),
  );
  return { peak: Math.max(0, ...sizes), read: sum(sizes), turns: sizes.length };
}

function skills(log: Row[], prompts: string[]): Set<string> {
  const loaded = log.flatMap((row) =>
    blocks(row)
      .filter((block) => block.type === 'tool_use' && block.name === 'Skill')
      .map((block) => String(block.input?.skill)),
  );
  return new Set([
    ...prompts.flatMap((said) => /^\/(?<name>[\w:-]+)(?:\s|$)/u.exec(said)?.groups?.name ?? []),
    ...loaded,
  ]);
}

// The person's messages, the agent's last reply before each, and what failed in between.
function timeline(log: Row[], main: Result[]): string[] {
  const failures = Map.groupBy(
    main.filter((result) => result.failed),
    (result) => result.row,
  );
  const entries: string[] = [];
  let reply = '';
  function flush() {
    if (reply !== '') entries.push(`**Agent:** ${cut(reply, 700)}`);
    reply = '';
  }
  for (const row of log) {
    const said = prompt(row);
    if (said !== undefined) {
      flush();
      entries.push(`**User, ${minute(row)}:** ${cut(said, 2000)}`);
    }
    if (row.type === 'assistant') reply = asText(row.message?.content) || reply;
    for (const failure of failures.get(row) ?? []) {
      entries.push(`**Failed:** \`${failure.shown}\` → ${oneLine(failure.text, 300)}`);
    }
  }
  flush();
  return entries;
}

function labels(log: Row[]): Pick<Digest, 'branch' | 'cwd' | 'title'> {
  const title = log.findLast((row) => row.agentName !== undefined) ?? log.findLast((row) => row.aiTitle !== undefined);
  return {
    branch: log.findLast((row) => row.gitBranch !== undefined)?.gitBranch ?? 'unknown',
    cwd: log.find((row) => row.cwd !== undefined)?.cwd ?? '',
    title: title?.agentName ?? title?.aiTitle ?? 'Untitled',
  };
}

function pulls(all: Result[]): Set<string> {
  return new Set(
    all
      .filter((result) => result.shown.includes('gh pr create'))
      .flatMap((result) => result.text.match(/https:\/\/[\w.-]+(?:\/[\w.-]+){2}\/pull\/\d+/gu) ?? []),
  );
}

function countFailed(all: Result[]): number {
  return all.filter((result) => result.failed).length;
}

export function digest(all: Row[], agents: Agent[], since: number): Digest {
  function recent(log: Row[]): Row[] {
    return log.filter((row) => Date.parse(row.timestamp ?? '') >= since);
  }
  const log = recent(all);
  const others = agents
    .map((agent) => ({ file: agent.file, log: recent(agent.log) }))
    .filter((agent) => agent.log.length > 0)
    .map(({ file, log: rowsOfAgent }) => ({ file, log: rowsOfAgent, results: results(rowsOfAgent) }));
  const logs = [log, ...others.map((agent) => agent.log)];
  const main = results(log);
  const everything = [...main, ...others.flatMap((agent) => agent.results)];
  const used = logs.map((each) => usage(each));
  const said = log.flatMap((row) => {
    const text = prompt(row);
    return text === undefined ? [] : [{ at: minute(row), text }];
  });
  return {
    ...labels(all),
    end: minute(log.at(-1)),
    failures: countFailed(main),
    outcomes: everything.map(({ failed, key, shown, text }) => ({
      error: failed ? text : undefined,
      key,
      shown,
      size: text.length,
    })),
    peak: Math.max(...used.map((each) => each.peak)),
    prompts: said.map(({ at, text }) => `${at} ${oneLine(text, 500)}`),
    pulls: pulls(everything),
    read: sum(used.map((each) => each.read)),
    skills: skills(
      logs.flat(),
      said.map(({ text }) => text),
    ),
    start: minute(log[0]),
    subagents: others.map((agent) => ({ failures: countFailed(agent.results), file: agent.file })),
    timeline: timeline(log, main),
    turns: sum(used.map((each) => each.turns)),
  };
}

// The 15 groups of calls with the highest total, each with the number of sessions it came up in.
export function rank(
  sessions: Digest[],
  weigh: (outcome: Outcome) => number,
): { key: string; total: number; calls: number; sessions: number; example: Outcome }[] {
  const groups = new Map<string, { total: number; calls: number; sessions: Set<Digest>; example: Outcome }>();
  for (const session of sessions) {
    for (const outcome of session.outcomes.filter((each) => weigh(each) > 0)) {
      const group = groups.get(outcome.key) ?? { calls: 0, example: outcome, sessions: new Set(), total: 0 };
      group.calls += 1;
      group.total += weigh(outcome);
      group.sessions.add(session);
      groups.set(outcome.key, group);
    }
  }
  return [...groups]
    .map(([key, { calls, example, sessions: used, total }]) => ({ calls, example, key, sessions: used.size, total }))
    .toSorted((a, b) => b.total - a.total)
    .slice(0, 15);
}
