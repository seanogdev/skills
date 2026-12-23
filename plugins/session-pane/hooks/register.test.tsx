import { expect, test } from 'claude-code/testing';

import {
  actions,
  age,
  inBatches,
  checkBar,
  countChecks,
  endLabels,
  endLaterCommand,
  githubUrl,
  orderPorts,
  parseColour,
  parseCwds,
  parseListeners,
  parsePr,
  parseReviews,
  parseSessions,
  settle,
  summaryKey,
  summaryPrompt,
  bullets,
  toggled,
  detailsQuery,
  parseDetails,
  terminal,
  toChanges,
} from './register';

const PANE = {
  component: 'Pane',
  plugin: 'session-pane',
  props: {
    bodyColumns: 40,
    isFocused: false,
    placement: 'dock',
    scroll: { bodyRows: 20, offset: 0 },
    title: 'Session',
    view: {},
  },
  requestId: 'session',
  surface: 'terminal',
} as const;
const worktree = {
  branch: 'x',
  github: 'https://github.com/o/r',
  isDefault: false,
  isWorktree: true,
  root: '/r/.claude/worktrees/x',
};

const DEFAULTS: Record<string, unknown> = {
  changes: [],
  collapsed: [],
  ending: false,
  ports: [],
  pr: null,
  repo: null,
  reviewScope: 'me',
  reviews: { shape: 'review-lists', value: { me: null, teams: null } },
  sessions: [],
  skills: {},
};
function noEnv() {
  return { value: undefined };
}
function store(values: Record<string, unknown>) {
  const held = new Map(Object.entries({ ...DEFAULTS, ...values }).map(([key, value]) => [key, { value, version: 1 }]));
  return {
    get: (_: unknown, e: { key: string }) => ({ value: held.get(e.key) }),
    held,
    set: (_: unknown, e: { key: string; value: unknown; ifVersion?: number }) => {
      const version = held.get(e.key)?.version ?? 0;
      if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } };
      held.set(e.key, { value: e.value, version: version + 1 });
      return { value: { isSet: true, version: version + 1 } };
    },
  };
}
const self = { cwd: worktree.root, id: 'aaaa1111', isCurrent: true, name: 'me', state: 'working' };
// The engine's lib is es2023, which has no Promise.withResolvers.
function deferred<T>() {
  const handle: { resolve?: (value: T) => void } = {};
  // eslint-disable-next-line promise/avoid-new -- the one place a test makes a promise it settles by hand
  const promise = new Promise<T>((resolve) => {
    handle.resolve = resolve;
  });
  return { promise, resolve: (value: T) => handle.resolve?.(value) };
}
async function tick() {
  const { promise, resolve } = deferred<null>();
  setTimeout(() => {
    resolve(null);
  }, 0);
  return promise;
}
async function ticks(count: number): Promise<void> {
  if (count === 0) return;
  await tick();
  await ticks(count - 1);
}
async function settled() {
  await ticks(20);
}
function seed(values: Record<string, unknown>) {
  return (_: unknown, e: { key: string }) => ({
    value: { value: { ...DEFAULTS, ...values }[e.key], version: 1 },
  });
}

const GIT_OUTPUT: Record<string, string> = {
  '--absolute-git-dir': `/r/.git/worktrees/x`,
  '--git-common-dir': '/r/.git',
  '--show-current': 'x',
  '--show-toplevel': worktree.root,
  'get-url': 'git@github.com:o/r.git',
  'symbolic-ref': 'origin/main',
};
function machineOutput(argv: readonly string[]) {
  if (argv[0] === 'git') return Object.entries(GIT_OUTPUT).find(([arg]) => argv.includes(arg))?.[1] ?? '';
  if (argv[0] === 'claude') return '[]';
  return '';
}
function worktreeDirs(argv: readonly string[], end = '') {
  if (argv.includes('--absolute-git-dir')) return `/r/.git/worktrees/x${end}`;
  if (argv.includes('--git-common-dir')) return `/r/.git${end}`;
  return '';
}
function machine(gh: () => unknown) {
  return (_: unknown, e: { argv: readonly string[] }) => {
    if (e.argv[0] === 'gh') return gh();
    return { value: { exitCode: 0, stderr: '', stdout: `${machineOutput(e.argv)}\n` } };
  };
}
function quietRepo($on: (event: string, hook: (...args: never[]) => unknown) => void) {
  const seen = { diffs: 0 };
  $on('session.info', () => ({ value: { transcriptPath: '/t/s.jsonl' } }));
  $on('vcs.diff', () => {
    seen.diffs += 1;
    return {
      base: 'HEAD',
      files: [{ added: 1, isBinary: false, isUntracked: false, path: 'a.ts', removed: 0, renamedFrom: null }],
    };
  });
  $on('vcs.status', () => ({ changes: [{ path: 'a.ts', state: 'modified' }], unpublished: 0 }));
  return seen;
}

test('the pane holds the repo links and dev servers', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ ports: [5173, 8080], repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.findAll({ text: /localhost/u, type: 'Link' })).toHaveLength(2);
  const code = await ui.find({ text: /Code/u, type: 'Link' });
  expect(code?.props.href).toBe('vscode://file/r/.claude/worktrees/x');
  const repoLink = await ui.find({ text: /Repo/u, type: 'Link' });
  expect(repoLink?.props.href).toBe('https://github.com/o/r');
  const devServer = await ui.find({ text: /localhost:5173/u, type: 'Link' });
  expect(devServer?.props.href).toBe('http://localhost:5173');
  await ui.unmount();
});

test('the split buttons open the repo beside Claude in the current terminal', async ($, on) => {
  on('env.get', (_, e) => ({ value: { REX_BIN_DIR: '/rex/bin', REX_BLOCK: 'block:1', TERM_PROGRAM: 'rex' }[e.name] }));
  on('state.get', seed({ repo: worktree }));
  const runs: (readonly string[])[] = [];
  on('process.run', (_, e) => {
    runs.push(e.argv);
    return { value: { exitCode: 0, stderr: '', stdout: '' } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'vertical' });
  await tick();
  expect(runs.at(-1)).toEqual(['/rex/bin/rex', 'split', '-b', 'block:1', '--split=right', '-c', worktree.root]);
  await ui.press({ key: 'horizontal' });
  await tick();
  expect(runs.at(-1)).toEqual(['/rex/bin/rex', 'split', '-b', 'block:1', '--split=below', '-c', worktree.root]);
  await ui.press({ key: 'new-tab' });
  await tick();
  expect(runs.at(-1)).toEqual(['/rex/bin/rex', 'window', 'new', '-c', worktree.root]);
  await ui.unmount();
});

test('only Rex gets a New tab button', async ($, on) => {
  on('env.get', (_, e) => ({ value: { TERM_PROGRAM: 'ghostty' }[e.name] }));
  on('state.get', seed({ repo: worktree }));
  const ui = await $.ui.mount(PANE);
  expect(await ui.find({ key: 'vertical', type: 'Button' })).toBeDefined();
  expect(await ui.find({ key: 'new-tab', type: 'Button' })).toBeUndefined();
  await ui.unmount();
});

test('an unknown terminal keeps the split buttons and says why they cannot split', async ($, on) => {
  on('env.get', (_, e) => ({ value: { TERM_PROGRAM: 'Apple_Terminal' }[e.name] }));
  on('state.get', seed({ repo: worktree }));
  const runs: (readonly string[])[] = [];
  on('process.run', (_, e) => {
    runs.push(e.argv);
    return { value: { exitCode: 0, stderr: '', stdout: '' } };
  });
  const toasts: string[] = [];
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: undefined };
  });
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ key: 'horizontal', type: 'Button' })).toBeDefined();
  await ui.press({ key: 'vertical' });
  await tick();
  expect(runs).toEqual([]);
  expect(toasts).toEqual(['Splits need Rex or Ghostty, not Apple_Terminal.']);
  await ui.unmount();
});

test('Ghostty opens through AppleScript with the root as an argument', () => {
  const ghostty = terminal('ghostty', '/a b');
  for (const argv of [ghostty!.vertical, ghostty!.horizontal]) {
    expect(argv[0]).toBe('osascript');
    expect(argv.at(-1)).toBe('/a b');
  }
  expect(terminal('rex', '/r')?.horizontal).toEqual(['rex', 'split', '--split=below', '-c', '/r']);
  expect(terminal('Apple_Terminal', '/r')).toBeNull();
});

function switching(fail: Partial<Record<'inspect' | 'process' | 'detach', true>> = {}) {
  const runs: (readonly string[])[] = [];
  const toasts: string[] = [];
  function answer(argv: readonly string[]) {
    if (argv.includes('inspect'))
      return fail.inspect
        ? { exitCode: 1, stdout: '' }
        : { exitCode: 0, stdout: JSON.stringify({ block: { block_id: 'block:9' } }) };
    if (argv.includes('com.superlogical.terminal.process'))
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          foreground: fail.process ? { name: 'claude', pid: 500 } : { name: 'claude', pid: 26_666 },
        }),
      };
    if (argv[0] === 'bash') return { exitCode: fail.detach ? 1 : 0, stdout: '' };
    return { exitCode: 0, stdout: '' };
  }
  return { answer, runs, toasts };
}
const me = { cwd: '/a', id: 'aaaa1111', isCurrent: true, name: 'me', pid: 500, state: 'working' };
const target = { cwd: '/p/lightspeed', id: 'fee22539', name: 'pr feedback', pid: 600, state: 'working' };

test('a session switches in place: this one detaches to the background and the block attaches the other', async ($, on) => {
  on('env.get', (_, e) => ({ value: { CLAUDE_CONFIG_DIR: '/h/.claude-work', REX_BIN_DIR: '/rex/bin' }[e.name] }));
  on('state.get', seed({ repo: worktree, sessions: [me, target] }));
  const { runs, answer } = switching();
  on('process.run', (_, e) => {
    runs.push(e.argv);
    return { value: { ...answer(e.argv), stderr: '' } };
  });
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /Sessions 2/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ key: 'switch:aaaa1111', type: 'Button' })).toBeUndefined();
  await ui.press({ key: 'switch:fee22539' });
  await ticks(5);
  expect(runs).toContainEqual(['env', '-u', 'REX_BLOCK', '/rex/bin/rex', 'block', 'inspect', '--json']);
  expect(runs.find((argv) => argv[0] === 'bash')?.at(-1)).toBe('26666');
  expect(runs.slice(-2)).toEqual([
    ['/rex/bin/rex', 'send', '-b', 'block:9', 'env CLAUDE_CONFIG_DIR=/h/.claude-work claude attach fee22539'],
    ['/rex/bin/rex', 'send-key', '-b', 'block:9', 'enter'],
  ]);
  expect(runs.some((argv) => argv.includes('split'))).toBe(false);
  await ui.unmount();
});

test('a background session splits the focused Rex block, not the one its daemon started in', async ($, on) => {
  on('env.get', (_, e) => ({ value: { REX_BIN_DIR: '/rex/bin', REX_BLOCK: 'block:1' }[e.name] }));
  on('state.get', seed({ repo: worktree, sessions: [me] }));
  const { runs, answer } = switching();
  on('process.run', (_, e) => {
    runs.push(e.argv);
    return { value: { ...answer(e.argv), stderr: '' } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'vertical' });
  await ticks(5);
  expect(runs.at(-1)).toEqual(['/rex/bin/rex', 'split', '-b', 'block:9', '--split=right', '-c', worktree.root]);
  await ui.press({ key: 'horizontal' });
  await ticks(5);
  expect(runs.at(-1)).toEqual(['/rex/bin/rex', 'split', '-b', 'block:9', '--split=below', '-c', worktree.root]);
  await ui.unmount();
});

test('a background session does not split a focused block that is not a Claude client', async ($, on) => {
  on('env.get', (_, e) => ({ value: { REX_BIN_DIR: '/rex/bin' }[e.name] }));
  on('state.get', seed({ repo: worktree, sessions: [me] }));
  const { runs, toasts, answer } = switching({ process: true });
  on('process.run', (_, e) => {
    runs.push(e.argv);
    return { value: { ...answer(e.argv), stderr: '' } };
  });
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: undefined };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'vertical' });
  await ticks(5);
  expect(runs.some((argv) => argv.includes('split'))).toBe(false);
  expect(toasts).toEqual(["Couldn't split: the focused Rex block is not a Claude client."]);
  await ui.unmount();
});

for (const [why, state, fail, message] of [
  ['this session is not in the background', { sessions: [target] }, {}, /not a background session/u],
  ['Rex is missing', { sessions: [me, target] }, { inspect: true }, /needs Rex/u],
  ['the focused block is the session itself', { sessions: [me, target] }, { process: true }, /not a Claude client/u],
  ['the client does not close', { sessions: [me, target] }, { detach: true }, /did not detach/u],
] as const)
  test(`switching fails and attaches nothing when ${why}`, async ($, on) => {
    on('env.get', noEnv);
    on('state.get', seed({ repo: worktree, ...state }));
    const { runs, toasts, answer } = switching(fail);
    on('process.run', (_, e) => {
      runs.push(e.argv);
      return { value: { ...answer(e.argv), stderr: '' } };
    });
    on('ui.toast', (_, e) => {
      toasts.push(e.text);
      return { value: {} };
    });
    const ui = await $.ui.mount(PANE);

    await ui.press({ key: 'switch:fee22539' });
    await ticks(5);
    expect(toasts.at(-1)).toMatch(message);
    expect(runs.some((argv) => argv.includes('send') || argv.includes('send-key'))).toBe(false);
    await ui.unmount();
  });

test('claude agents output keeps only the background sessions', () => {
  const output = JSON.stringify([
    { cwd: '/a', kind: 'interactive', name: 'me', sessionId: 'aaaa', status: 'busy' },
    {
      cwd: '/b',
      id: 'fee22539',
      kind: 'background',
      name: 'pr feedback',
      pid: 600,
      sessionId: 'fee22539-1',
      state: 'working',
      status: 'busy',
    },
    { cwd: '/c', kind: 'background', name: 'issue', sessionId: '7b865daa-1', status: 'idle' },
  ]);
  expect(parseSessions(output, '7b865daa-1')).toEqual([
    { cwd: '/b', id: 'fee22539', isCurrent: false, name: 'pr feedback', pid: 600, state: 'working' },
    { cwd: '/c', id: '7b865daa', isCurrent: true, name: 'issue', state: 'idle' },
  ]);
  expect(parseSessions('not json')).toEqual([]);
});

test('a session ends with claude stop, its worktree is removed, then claude rm, and it leaves the list', async ($, on) => {
  const other = { cwd: '/b', id: 'fee22539', name: 'pr feedback', state: 'done' };
  const state = store({ repo: worktree, sessions: [other] });
  on('env.get', (_, e) => ({ value: { CLAUDE_CONFIG_DIR: '/h/.claude-work' }[e.name] }));
  on('state.get', state.get);
  on('state.set', state.set);
  const runs: (readonly string[])[] = [];
  on('process.run', (_, e) => {
    runs.push(e.argv);
    const stdout = worktreeDirs(e.argv, '\n');
    return { value: { exitCode: 0, stderr: '', stdout } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'end:fee22539' });
  await tick();
  expect(runs.filter((argv) => !argv.includes('rev-parse'))).toEqual([
    ['env', 'CLAUDE_CONFIG_DIR=/h/.claude-work', 'claude', 'stop', 'fee22539'],
    ['git', '--git-dir=/r/.git', 'worktree', 'remove', '/b'],
    ['env', 'CLAUDE_CONFIG_DIR=/h/.claude-work', 'claude', 'rm', 'fee22539'],
  ]);
  expect(state.held.get('sessions')?.value).toEqual([]);
  await ui.unmount();
});

test('a session claude rm refuses stays listed and says why', async ($, on) => {
  const other = { cwd: '/b', id: 'fee22539', name: 'pr feedback', state: 'done' };
  const state = store({ repo: worktree, sessions: [other] });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('process.run', (_, e) => ({
    value: { exitCode: e.argv[1] === 'rm' ? 1 : 0, stderr: 'worktree has unpushed commits\n', stdout: '' },
  }));
  const toasts: string[] = [];
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: undefined };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'end:fee22539' });
  await tick();
  expect(toasts).toEqual(["Stopped pr feedback but couldn't remove it: worktree has unpushed commits"]);
  expect(state.held.get('sessions')?.value).toEqual([other]);
  await ui.unmount();
});

test('a dirty worktree is not removed and the session stays listed', async ($, on) => {
  const other = { cwd: '/b', id: 'fee22539', name: 'pr feedback', state: 'done' };
  const state = store({ repo: worktree, sessions: [other] });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  const runs: (readonly string[])[] = [];
  on('process.run', (_, e) => {
    runs.push(e.argv);
    if (e.argv.includes('worktree'))
      return { value: { exitCode: 128, stderr: "fatal: '/b' contains modified or untracked files\n", stdout: '' } };
    const stdout = worktreeDirs(e.argv);
    return { value: { exitCode: 0, stderr: '', stdout } };
  });
  const toasts: string[] = [];
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: undefined };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'end:fee22539' });
  await tick();
  expect(toasts).toEqual([
    "Stopped pr feedback but couldn't remove it: fatal: '/b' contains modified or untracked files",
  ]);
  expect(runs.some((argv) => argv.includes('rm'))).toBe(false);
  expect(state.held.get('sessions')?.value).toEqual([other]);
  await ui.unmount();
});

test('the current session has no end button', async ($, on) => {
  on('env.get', noEnv);
  on(
    'state.get',
    seed({ repo: worktree, sessions: [{ cwd: '/a', id: 'aaaa1111', isCurrent: true, name: 'me', state: 'working' }] }),
  );
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ key: 'end:aaaa1111', type: 'Button' })).toBeUndefined();
  await ui.unmount();
});

test('outside a repo the pane says so', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({}));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /Not in a git repository/u, type: 'Text' })).toBeDefined();
  await ui.unmount();
});

test('the SESSION_LABEL band heads the pane', async ($, on) => {
  on('env.get', (_, e) => ({ value: e.name === 'SESSION_LABEL' ? 'Work' : '#1E2A5E' }));
  on('state.get', seed({ repo: worktree }));
  const ui = await $.ui.mount(PANE);

  const band = await ui.find({ text: /^WORK$/u, type: 'Text' });
  expect(band?.props).toMatchObject({
    backgroundColor: '#1e2a5e',
    weight: 'semibold',
  });
  await ui.unmount();
});

test('with no SESSION_LABEL the pane has no band', async ($, on) => {
  on('env.get', (_, e) => ({ value: e.name === 'SESSION_LABEL' ? undefined : '#1e2a5e' }));
  on('state.get', seed({ repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /WORK/u, type: 'Text' })).toBeUndefined();
  await ui.unmount();
});

test('a skill button runs its command once while it is queued', async ($, on) => {
  const state = store({ repo: worktree });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  const commands: string[] = [];
  on('command.run', async (_, e) => {
    commands.push(e.command);
    return deferred<never>().promise;
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'sship' });
  await tick();
  expect(commands).toEqual(['sship']);
  expect(state.held.get('skills')?.value).toEqual({ sship: 'queued' });
  await ui.press({ key: 'sship' });
  await tick();
  expect(commands).toEqual(['sship']);
  await ui.unmount();
});

test('a skill started from its button stays running while its turn runs', async ($, on) => {
  const state = store({ repo: worktree });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('command.run', () => ({ text: '' }));
  on('session.info', () => ({ value: { state: { status: 'busy' } } }));
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'sship' });
  await tick();
  expect(state.held.get('skills')?.value).toEqual({ sship: 'running' });
  await ui.unmount();
});

test('a skill whose run ended with the session idle is settled at once', async ($, on) => {
  const state = store({ repo: worktree });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('command.run', () => ({ text: '' }));
  on('session.info', () => ({ value: { state: { status: 'idle' } } }));
  on('process.run', () => ({ value: { exitCode: 1, stderr: '', stdout: '' } }));
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'sship' });
  await tick();
  expect(state.held.get('skills')?.value).toEqual({});
  await ui.unmount();
});

const helper = { description: 'Fix the tests', id: 'agent-1', name: 'helper', type: 'general-purpose' };
const VIEWING_HELPER = { ...PANE, props: { ...PANE.props, view: { agentId: helper.id } } };

test('a skill button sends its skill to the agent in view, not the main conversation', async ($, on) => {
  const state = store({ repo: worktree, skills: { sship: 'running' } });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('agent.list', () => ({ value: [helper] }));
  const commands: string[] = [];
  on('command.run', (_, e) => {
    commands.push(e.command);
    return { text: '' };
  });
  const sent: { to: string; text: string }[] = [];
  on('session.send', (_, e) => {
    sent.push({ text: e.text, to: e.to });
    return { isDelivered: true };
  });
  const toasts: string[] = [];
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: {} };
  });
  const ui = await $.ui.mount(VIEWING_HELPER);

  expect(await ui.find({ text: '→ helper', type: 'Text' })).toBeDefined();
  await ui.press({ key: 'sship' });
  await settled();
  expect(commands).toEqual([]);
  expect(sent).toHaveLength(1);
  expect(sent[0].text).toContain('/sship');
  expect(toasts).toEqual(['Sent /sship to helper']);
  expect(state.held.get('skills')?.value).toEqual({ sship: 'running' });
  await ui.unmount();
});

test('a skill the agent in view could not be sent says why', async ($, on) => {
  const state = store({ repo: worktree });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('agent.list', () => ({ value: [helper] }));
  on('session.send', () => ({ isDelivered: false, reason: 'no such agent' }));
  const toasts: string[] = [];
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: {} };
  });
  const ui = await $.ui.mount(VIEWING_HELPER);

  await ui.press({ key: 'sreview' });
  await settled();
  expect(toasts).toEqual(["Couldn't send /sreview to helper: no such agent"]);
  await ui.unmount();
});

test('End session ends the session even while an agent is in view', async ($, on) => {
  const state = store({ repo: worktree, sessions: [self] });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('agent.list', () => ({ value: [helper] }));
  const commands: string[] = [];
  on('command.run', (_, e) => {
    commands.push(e.command);
    return { text: '' };
  });
  const sent: string[] = [];
  on('session.send', (_, e) => {
    sent.push(e.text);
    return { isDelivered: true };
  });
  on('session.info', () => ({ value: { state: { status: 'busy' } } }));
  const ui = await $.ui.mount(VIEWING_HELPER);

  await ui.press({ key: 'stidy' });
  await tick();
  expect(commands).toEqual(['stidy']);
  expect(sent).toEqual([]);
  await ui.unmount();
});

test('a skill the engine refused is no longer queued', async ($, on) => {
  const state = store({ repo: worktree, sessions: [self] });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  on('command.run', () => {
    throw new Error('refused');
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'stidy' });
  await tick();
  expect(state.held.get('skills')?.value).toEqual({});
  expect(state.held.get('ending')?.value).toBe(false);
  await ui.unmount();
});

test('End session in a worktree cleans the branch first and marks the session ending', async ($, on) => {
  const state = store({ repo: worktree, sessions: [self] });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  const commands: string[] = [];
  on('command.run', (_, e) => {
    commands.push(e.command);
    return { text: '' };
  });
  on('session.info', () => ({ value: { state: { status: 'busy' } } }));
  const ui = await $.ui.mount(PANE);

  const end = await ui.find({ key: 'stidy', type: 'Button' });
  expect(end?.props.label).toBe('󰗼 Remove worktree & end');
  await ui.press({ key: 'stidy' });
  await tick();
  expect(commands).toEqual(['stidy']);
  expect(state.held.get('ending')?.value).toBe(true);
  await ui.unmount();
});

test('End session on the default branch ends at once', async ($, on) => {
  const state = store({ repo: { ...worktree, isDefault: true, isWorktree: false }, sessions: [self] });
  on('env.get', noEnv);
  on('state.get', state.get);
  on('state.set', state.set);
  const commands: string[] = [];
  on('command.run', (_, e) => {
    commands.push(e.command);
    return { text: '' };
  });
  const runs: (readonly string[])[] = [];
  on('process.run', (_, e) => {
    runs.push(e.argv);
    return { value: { exitCode: 0, stderr: '', stdout: '' } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'stidy' });
  await tick();
  expect(commands).toEqual([]);
  expect(runs).toEqual([endLaterCommand(self)]);
  await ui.unmount();
});

test('End session says what it removes first', () => {
  expect(endLabels(worktree).label).toBe('󰗼 Remove worktree & end');
  expect(endLabels({ ...worktree, isWorktree: false }).label).toBe('󰗼 Delete branch & end');
  expect(endLabels({ ...worktree, isDefault: true, isWorktree: false }).label).toBe('󰗼 End session');
});

test('a session that is not a background one has no End session', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ key: 'stidy', type: 'Button' })).toBeUndefined();
  await ui.unmount();
});

test('the session ends from a shell in its own process session, so stopping it does not kill the shell', () => {
  const argv = endLaterCommand(self, "/h/it's");
  expect(argv.slice(0, 6)).toEqual(['perl', '-MPOSIX', '-e', 'fork and exit; POSIX::setsid(); exec @ARGV', 'sh', '-c']);
  expect(argv[6]).toBe(
    String.raw`exec </dev/null >>/tmp/session-pane-end.log 2>&1; trap '' HUP; cd /; sleep 2; env 'CLAUDE_CONFIG_DIR=/h/it'\''s' claude stop aaaa1111; env 'CLAUDE_CONFIG_DIR=/h/it'\''s' claude rm aaaa1111`,
  );
});

test('the skills shown follow the branch and the PR', () => {
  function keys(repo: typeof worktree, state?: string) {
    return actions(repo, state ? ({ state } as never) : null).map((action) => action.command);
  }
  expect(keys({ ...worktree, isDefault: true, isWorktree: false })).toEqual([
    'sbuild',
    'sreview',
    'ssimplify',
    'sperf',
    'sqa',
    'sship',
    'spr',
    'sfix',
    'stidy',
  ]);
  expect(keys(worktree, 'OPEN')).toEqual([
    'sbuild',
    'sreview',
    'ssimplify',
    'sperf',
    'sqa',
    'sship',
    'spr',
    'sfix',
    'sconflict',
    'stidy',
  ]);
  expect(keys(worktree, 'MERGED')).toEqual([
    'sbuild',
    'sreview',
    'ssimplify',
    'sperf',
    'sqa',
    'sship',
    'spr',
    'sfix',
    'stidy',
  ]);
});

test('only a six-digit hex colour counts', () => {
  expect(parseColour('#1E2A5E')).toBe('#1e2a5e');
  expect(parseColour('indigo')).toBeUndefined();
  expect(parseColour()).toBeUndefined();
});

test('Claude sessions and agent browsers are not dev servers', () => {
  const output = [
    'p1',
    'cclaude',
    'n127.0.0.1:57019',
    'p2',
    'cChromium',
    'n*:9222',
    'p3',
    'cchrome-headless-shell',
    'n*:9223',
    'p4',
    'cvite',
    'n*:5173',
  ].join('\n');
  expect(parseListeners(output)).toEqual([{ pid: '4', port: 5173 }]);
});

test('lsof listeners skip the browser tools and repeats', () => {
  const output = [
    'p1',
    'cvite',
    'n*:5173',
    'n[::1]:5173',
    'p2',
    'cagent-browser',
    'n*:9222',
    'p3',
    'cnode',
    'n127.0.0.1:53',
  ].join('\n');
  expect(parseListeners(output)).toEqual([
    { pid: '1', port: 5173 },
    { pid: '3', port: 53 },
  ]);
});

test('only processes running inside the repo count', () => {
  const output = ['p1', 'fcwd', 'n/r', 'p2', 'fcwd', 'n/r/web', 'p3', 'fcwd', 'n/rx'].join('\n');
  expect([...parseCwds(output, '/r')]).toEqual(['1', '2']);
});

test('dev ports come first, three at most', () => {
  expect(orderPorts([53_772, 53, 5173, 8080, 5173])).toEqual([5173, 8080, 53]);
});

test('a GitHub remote becomes its web address', () => {
  expect(githubUrl('git@github.com:o/r.git')).toBe('https://github.com/o/r');
  expect(githubUrl('https://gitlab.com/o/r')).toBeNull();
});

test('the pane shows the PR status and opens it on GitHub', async ($, on) => {
  const pr = {
    additions: 40,
    checks: { failed: 1, passed: 3, pending: 0 },
    comments: 2,
    deletions: 5,
    failing: ['lint'],
    files: 3,
    merge: 'BLOCKED',
    number: 7,
    review: 'CHANGES_REQUESTED',
    state: 'OPEN',
    title: 'Add a pane',
    url: 'https://github.com/o/r/pull/7',
  };
  on('env.get', noEnv);
  on('state.get', seed({ pr: { shape: 'pr-2', value: pr }, repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /^󰙅 x$/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: / Open /u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: /Add a pane/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: /Changes requested/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: /✗ lint/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: /Blocked/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: /● /u, type: 'Text' })).toBeUndefined();
  const prLink = await ui.find({ text: /PR ↗/u, type: 'Link' });
  expect(prLink?.props.href).toBe(pr.url);
  await ui.unmount();
});

test('gh pr view output becomes a PR summary', () => {
  const output = JSON.stringify({
    additions: 10,
    changedFiles: 4,
    comments: [{}, {}],
    deletions: 2,
    isDraft: true,
    mergeStateStatus: 'CLEAN',
    number: 7,
    reviewDecision: '',
    state: 'OPEN',
    statusCheckRollup: [
      { conclusion: 'SUCCESS', name: 'build' },
      { conclusion: '', name: 'test' },
      { context: 'ci/lint', state: 'FAILURE' },
      { context: 'ci/deploy', state: 'PENDING' },
    ],
    title: 't',
    url: 'u',
  });
  expect(parsePr(output)).toEqual({
    additions: 10,
    checks: { failed: 1, passed: 1, pending: 2 },
    comments: 2,
    deletions: 2,
    failing: ['ci/lint'],
    files: 4,
    merge: '',
    number: 7,
    review: '',
    state: 'DRAFT',
    title: 't',
    url: 'u',
  });
  expect(parsePr('not json')).toBeNull();
  expect(countChecks([])).toEqual({ failed: 0, passed: 0, pending: 0 });
});

test('the checks bar keeps every outcome visible', () => {
  expect(checkBar({ failed: 0, passed: 0, pending: 0 })).toEqual([]);
  expect(checkBar({ failed: 1, passed: 99, pending: 0 }, 10)).toEqual([
    { cells: 9, colour: 'green' },
    { cells: 1, colour: 'red' },
  ]);
});

test('a PR stored before the status fields is declined', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ pr: { number: 7, state: 'OPEN', title: 'Old', url: 'u' }, repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /No PR/u, type: 'Text' })).toBeDefined();
  await ui.unmount();
});

test('/session-pane hides a shown pane and shows a hidden one', async ($, on) => {
  on(
    'process.run',
    machine(() => ({ value: { exitCode: 1, stderr: '', stdout: '' } })),
  );
  quietRepo(on as never);
  let isShown = true;
  const closed: string[] = [];
  on('ui.panes', () => ({ value: isShown ? [{ id: 'session', isShown: true }] : [] }));
  on('ui.close', (_, e) => {
    closed.push(e.id);
    return { value: undefined };
  });
  const opened: unknown[] = [];
  on('ui.open', (_, e) => {
    opened.push(e);
    return { value: { isPlaced: true } };
  });
  on('env.get', noEnv);

  expect(await $.command.run({ args: '', command: 'session-pane' })).toMatchObject({ text: 'Session pane closed.' });
  isShown = false;
  expect(await $.command.run({ args: '', command: 'session-pane' })).toMatchObject({ text: 'Session pane opened.' });
  expect(closed).toEqual(['session']);
  expect(opened).toEqual([{ backgroundColor: 'black', id: 'session', title: 'Session' }]);
  await settled();
});

test('the pane is titled with SESSION_LABEL', async ($, on) => {
  on(
    'process.run',
    machine(() => ({ value: { exitCode: 1, stderr: '', stdout: '' } })),
  );
  quietRepo(on as never);
  const opened: { title?: string }[] = [];
  on('ui.panes', () => ({ value: [] }));
  on('ui.open', (_, e) => {
    opened.push(e);
    return { value: { isPlaced: true } };
  });
  on('env.get', (_, e) => ({ value: e.name === 'SESSION_LABEL' ? ' Work ' : undefined }));

  await $.command.run({ args: '', command: 'session-pane' });
  expect(opened[0]?.title).toBe('Work');
  await settled();
});

test('the pane lists uncommitted changes with their line counts', async ($, on) => {
  on('env.get', noEnv);
  const edited = Array.from({ length: 8 }, (_, i) => ({ added: 2, path: `src/f${i}.ts`, removed: 1, status: 'M' }));
  on('state.get', seed({ changes: edited, repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /8 uncommitted/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: /^\+16$/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: 'src/f5.ts', type: 'Text' })).toBeDefined();
  expect(await ui.find({ text: 'src/f6.ts', type: 'Text' })).toBeUndefined();
  expect(await ui.find({ text: /\+2 more/u, type: 'Text' })).toBeDefined();
  await ui.unmount();
});

test('the change totals open the repo in VS Code', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ changes: [{ added: 1, path: 'a.ts', removed: 0, status: 'M' }], repo: worktree }));
  const ui = await $.ui.mount(PANE);

  const totals = await ui.find({ text: /\+1 −0/u, type: 'Link' });
  expect(totals?.props.href).toBe('vscode://file/r/.claude/worktrees/x');
  await ui.unmount();
});

test('a file opens its diff in the configured diff tool', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ changes: [{ added: 1, path: 'src/a.ts', removed: 0, status: 'M' }], repo: worktree }));
  const runs: { argv: readonly string[]; cwd?: string }[] = [];
  on('process.run', (_, e) => {
    runs.push({ argv: e.argv, cwd: e.init?.cwd });
    return { value: { exitCode: 0, stderr: '', stdout: e.argv[1] === 'config' ? 'vscode\n' : '' } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'diff:src/a.ts' });
  await tick();
  expect(runs.at(-1)).toEqual({
    argv: ['git', 'difftool', '--no-prompt', 'HEAD', '--', 'src/a.ts'],
    cwd: worktree.root,
  });
  await ui.unmount();
});

test('a file with no diff tool set asks for one', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ changes: [{ added: 1, path: 'src/a.ts', removed: 0, status: 'M' }], repo: worktree }));
  const toasts: string[] = [];
  on('process.run', () => ({ value: { exitCode: 1, stderr: '', stdout: '' } }));
  on('ui.toast', (_, e) => {
    toasts.push(e.text);
    return { value: undefined };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'diff:src/a.ts' });
  await tick();
  expect(toasts).toEqual(["Set git's diff.tool to open a file's diff."]);
  await ui.unmount();
});

test('a clean tree has no changes card', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ repo: worktree }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /uncommitted/u, type: 'Text' })).toBeUndefined();
  await ui.unmount();
});

function diffFile(path: string, extra: object = {}) {
  return { added: 1, isBinary: false, isUntracked: false, path, removed: 2, renamedFrom: null, ...extra };
}

test('the engine diff and status become changes', () => {
  const files = [
    diffFile('a b.ts'),
    diffFile('src/new.ts', { renamedFrom: 'src/old.ts' }),
    diffFile('notes.md', { added: 4, isUntracked: true, removed: 0 }),
    diffFile('gone.ts', { added: 0 }),
    diffFile('both.ts'),
  ];
  const states = [
    { path: 'a b.ts', state: 'modified' },
    { path: 'gone.ts', state: 'deleted' },
    { path: 'both.ts', state: 'conflict' },
  ] as const;
  expect(toChanges(files, states).map((change) => `${change.status} ${change.path} +${change.added}`)).toEqual([
    'M a b.ts +1',
    'R src/new.ts +1',
    '? notes.md +4',
    'D gone.ts +0',
    'U both.ts +1',
  ]);
});

test('a queued or running skill shows its progress in place of its button', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ repo: worktree, sessions: [self], skills: { sship: 'running', stidy: 'queued' } }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ key: 'sship', type: 'Button' })).toBeUndefined();
  expect(await ui.find({ text: /Shipping…/u, type: 'Text' })).toBeDefined();
  expect(await ui.find({ key: 'stidy', type: 'Button' })).toBeUndefined();
  expect(await ui.find({ text: /Removing worktree…/u, type: 'Text' })).toBeDefined();
  await ui.unmount();
});

test('running a skill marks it running', async ($, on) => {
  const writes: unknown[] = [];
  on('state.get', seed({}));
  on('state.set', (_, e) => {
    writes.push([e.key, e.value]);
    return { value: { version: 2 } };
  });
  on('command.run', () => ({ text: '' }));

  await $.command.run({ args: '', command: 'sfix' });
  expect(writes).toContainEqual(['skills', { sfix: 'running' }]);
});

test('a turn ends the skills that ran, leaving queued ones and a ship still watching', () => {
  const runs = { sfix: 'running', sship: 'running', stidy: 'queued' } as const;
  expect(settle(runs, false)).toEqual({ stidy: 'queued' });
  expect(settle(runs, true)).toEqual({ sship: 'running', stidy: 'queued' });
});

const awaiting = {
  author: 'sam',
  isDraft: false,
  number: 42,
  repo: 'o/api',
  summary: 'Retries failed uploads three times. It stops lost files on flaky networks.',
  title: 'Add retries to the uploader',
  updatedAt: '2026-12-07T10:00:00Z',
  url: 'https://github.com/o/api/pull/42',
};
function lists(mine: unknown[] | null, teams: unknown[] | null = null) {
  return { shape: 'review-lists', value: { me: mine, teams } };
}
function listed(held: { held: Map<string, { value: unknown }> }) {
  return (
    held.held.get('reviews')!.value as { value: Record<string, { summary: string | null; number: number }[] | null> }
  ).value;
}
function searched(nodes: unknown[]) {
  return JSON.stringify({ data: { search: { nodes } } });
}
function isSearch(argv: readonly string[]) {
  return argv.some((arg) => arg.startsWith('q='));
}
const searchOutput = searched([
  {
    author: { login: 'sam' },
    isDraft: false,
    number: 42,
    repository: { nameWithOwner: 'o/api' },
    title: awaiting.title,
    updatedAt: awaiting.updatedAt,
    url: awaiting.url,
    viewerSubscription: 'SUBSCRIBED',
  },
]);

test('PRs awaiting review list with their summaries', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ repo: worktree, reviews: lists([awaiting]) }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ label: 'api#42', type: 'Link' })).toBeTruthy();
  expect(await ui.find({ text: /Retries failed uploads/u })).toBeTruthy();
  expect(await ui.find({ text: /@sam/u })).toBeTruthy();
});

test('a panel collapses to its header, and the choice is saved for the next session', async ($, on) => {
  const held = store({ repo: worktree });
  const saved: unknown[] = [];
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  on('store.set', (_, e) => {
    saved.push(e.value);
    return { value: { isSet: true, version: 1 } };
  });
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ key: 'sship', type: 'Button' })).toBeTruthy();
  await ui.press({ key: 'fold:skills' });
  await ui.unmount();
  const folded = await $.ui.mount(PANE);
  expect(await folded.find({ key: 'sship', type: 'Button' })).toBeUndefined();
  expect(await folded.find({ text: /^Skills$/u })).toBeTruthy();
  expect(await folded.find({ label: 'Expand skills', type: 'Button' })).toBeTruthy();
  expect(saved.at(-1)).toEqual(['skills']);

  await folded.press({ key: 'fold:skills' });
  await folded.unmount();
  const unfolded = await $.ui.mount(PANE);
  expect(await unfolded.find({ key: 'sship', type: 'Button' })).toBeTruthy();
  expect(saved.at(-1)).toEqual([]);
});

test('a collapsed branch section keeps the branch and PR state in its heading', async ($, on) => {
  const pr = {
    additions: 1,
    checks: { failed: 0, passed: 1, pending: 0 },
    comments: 0,
    deletions: 0,
    failing: [],
    files: 1,
    merge: '',
    number: 7,
    review: 'APPROVED',
    state: 'OPEN',
    title: 'Add a pane',
    url: 'https://github.com/o/r/pull/7',
  };
  on('env.get', noEnv);
  on('state.get', seed({ collapsed: ['pr'], pr: { shape: 'pr-2', value: pr }, repo: worktree }));
  const ui = await $.ui.mount(PANE);
  expect(await ui.find({ text: /^x$/u })).toBeTruthy();
  expect(await ui.find({ text: / Open /u })).toBeTruthy();
  expect(await ui.find({ text: /^#7$/u })).toBeTruthy();
  expect(await ui.find({ text: /Approved/u })).toBeTruthy();
  expect(await ui.find({ text: /Add a pane/u })).toBeUndefined();
});

test('a collapsed terminal section hides the split buttons', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ collapsed: ['terminal'], repo: worktree }));
  const ui = await $.ui.mount(PANE);
  expect(await ui.find({ text: /No PR for this branch/u })).toBeTruthy();
  expect(await ui.find({ key: 'vertical', type: 'Button' })).toBeUndefined();
});

test('toggling a panel adds or removes only that panel', () => {
  expect(toggled(['pr'], 'skills')).toEqual(['pr', 'skills']);
  expect(toggled(['pr', 'skills'], 'pr')).toEqual(['skills']);
});

test('the whole pane scrolls as one', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ repo: worktree, reviews: lists([awaiting]) }));
  const ui = await $.ui.mount(PANE);
  expect(await ui.drawn()).toMatchObject({ props: { overflowY: 'scroll' }, type: 'Box' });
});

test('each summary line shows its label', async ($, on) => {
  on('env.get', noEnv);
  on(
    'state.get',
    seed({
      repo: worktree,
      reviews: lists([{ ...awaiting, summary: '• Since your review: Caps retries\n• Summary: Retries uploads' }]),
    }),
  );
  const ui = await $.ui.mount(PANE);
  expect(await ui.find({ text: /^Since your review: $/u })).toBeTruthy();
  expect(await ui.find({ text: /^Caps retries$/u })).toBeTruthy();
  expect(await ui.find({ text: /^Summary: $/u })).toBeTruthy();
});

test('a PR not yet summarised says so', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ reviews: lists([{ ...awaiting, summary: null }]) }));
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ text: /Summarising…/u })).toBeTruthy();
});

function sharedStore(on: Parameters<Parameters<typeof test>[1]>[1], initial: Record<string, unknown> = {}) {
  const held = new Map(Object.entries(initial).map(([key, value]) => [key, { value, version: 1 }]));
  on('store.get', (_, e) => {
    const entry = held.get(e.key) ?? { value: undefined, version: 0 };
    return e.isVersioned ? entry : { value: entry.value };
  });
  on('store.set', (_, e) => {
    const version = held.get(e.key)?.version ?? 0;
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } };
    held.set(e.key, { value: e.value, version: version + 1 });
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: version + 1 } };
  });
  return held;
}

function details(extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    data: {
      p0: {
        baseRefOid: 'base',
        body: 'Uploads drop on bad wifi.',
        commits: {
          nodes: [
            { commit: { committedDate: '2026-12-07T09:00:00Z', messageHeadline: 'Retry uploads' } },
            { commit: { committedDate: '2026-12-07T11:00:00Z', messageHeadline: 'Cap retries at three' } },
          ],
        },
        headRefOid: 'head',
        viewerLatestReview: null,
        ...extra,
      },
    },
  });
}

function ghOutput(argv: readonly string[], outputs: { search: string; details: string; other?: string }) {
  if (isSearch(argv)) return outputs.search;
  if (argv[2] === 'graphql') return outputs.details;
  return outputs.other ?? '+retry()';
}

function summarising(on: Parameters<Parameters<typeof test>[1]>[1], detailsOutput: string, answer: string) {
  const runs: string[][] = [];
  const asked: { model?: string; prompt: string; effort?: string }[] = [];
  on('process.run', (_, e) => {
    runs.push(e.argv);
    const stdout = ghOutput(e.argv, { details: detailsOutput, search: searchOutput });
    return { value: { exitCode: 0, stderr: '', stdout } };
  });
  on('model.complete', (_, e) => {
    asked.push({ effort: e.effort, model: e.model, prompt: e.prompt });
    return {
      value: {
        isAnswered: true,
        model: 'haiku',
        text: answer,
        usage: { cache_creation_input_tokens: 0, cache_read_input_tokens: 0, input_tokens: 1, output_tokens: 1 },
      },
    };
  });
  return { asked, runs };
}

test('Refresh searches for review requests and summarises new PRs with Haiku in one bullet', async ($, on) => {
  const held = store({ repo: worktree, reviews: lists([awaiting]) });
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on);
  const { runs, asked } = summarising(on, details(), ' Adds upload retries. ');
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);

  expect(runs[0]).toContain('q=is:pr is:open archived:false user-review-requested:@me sort:updated-desc');
  expect(runs.filter((argv) => argv[2] === 'graphql' && !isSearch(argv))).toHaveLength(1);
  expect(runs.find((argv) => argv.some((arg) => arg.includes('/compare/')))).toContain(
    'repos/o/api/compare/base...head',
  );
  expect(asked[0]?.model).toBe('haiku');
  expect(asked[0]?.effort).toBe('low');
  expect(asked[0]?.prompt).toContain('Uploads drop on bad wifi.');
  expect(asked[0]?.prompt).toContain('+retry()');
  expect(asked[0]?.prompt).not.toContain('Since your last review');
  expect(listed(held).me?.[0]?.summary).toBe('• Summary: Adds upload retries.');
});

test('a PR I reviewed leads with what changed since that review', async ($, on) => {
  const held = store({ repo: worktree, reviews: lists([awaiting]) });
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on);
  const reviewed = details({
    viewerLatestReview: { commit: { oid: 'seen' }, state: 'COMMENTED', submittedAt: '2026-12-07T10:00:00Z' },
  });
  const { runs, asked } = summarising(on, reviewed, 'Caps retries at three\nRetries failed uploads\nExtra line');
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);

  expect(runs.find((argv) => argv.some((arg) => arg.includes('/compare/')))).toContain(
    'repos/o/api/compare/seen...head',
  );
  expect(asked[0]?.prompt).toContain('Since your last review:\n+retry()');
  expect(asked[0]?.prompt).not.toContain('Diff:');
  expect(listed(held).me?.[0]?.summary).toBe(
    '• Since your review: Caps retries at three\n• Summary: Retries failed uploads',
  );
});

test('with no new commits since my review, the prompt says so without a diff request', async ($, on) => {
  const held = store({ repo: worktree, reviews: lists([awaiting]) });
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on);
  const reviewed = details({
    viewerLatestReview: { commit: { oid: 'head' }, state: 'APPROVED', submittedAt: '2026-12-07T12:00:00Z' },
  });
  const { runs, asked } = summarising(on, reviewed, '• No code changes since your review\n• Retries failed uploads');
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);

  expect(runs.some((argv) => argv.some((arg) => arg.includes('/compare/')))).toBe(false);
  expect(asked[0]?.prompt).toContain('Since your last review:\n(no code changes)');
});

test('when the reviewed commit is gone, the commits after the review stand in for the diff', async ($, on) => {
  const held = store({ repo: worktree, reviews: lists([awaiting]) });
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on);
  const reviewed = details({
    viewerLatestReview: { commit: { oid: 'force-pushed' }, state: 'COMMENTED', submittedAt: '2026-12-07T10:00:00Z' },
  });
  const asked: string[] = [];
  on('process.run', (_, e) => {
    const isCompare = e.argv.some((arg) => arg.includes('/compare/'));
    const stdout = ghOutput(e.argv, { details: reviewed, other: '', search: searchOutput });
    return { value: { exitCode: isCompare ? 1 : 0, stderr: '', stdout } };
  });
  on('model.complete', (_, e) => {
    asked.push(e.prompt);
    return {
      value: {
        isAnswered: true,
        model: 'haiku',
        text: '• Caps retries',
        usage: { cache_creation_input_tokens: 0, cache_read_input_tokens: 0, input_tokens: 1, output_tokens: 1 },
      },
    };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);

  expect(asked[0]).toContain('Since your last review:\n- Cap retries at three');
  expect(asked[0]).not.toContain('- Retry uploads\n\nDescription');
});

test('one GraphQL query fetches the details of every PR, matched back by alias', () => {
  const query = detailsQuery(['https://github.com/o/a/pull/1', 'https://github.com/o/b/pull/2']);
  expect(query).toContain('p0: resource(url: "https://github.com/o/a/pull/1")');
  expect(query).toContain('p1: resource(url: "https://github.com/o/b/pull/2")');
  expect(parseDetails(JSON.stringify({ data: { p1: { body: 'b' } } }), 2)).toEqual([null, { body: 'b' }]);
  expect(parseDetails('not json', 2)).toEqual([null, null]);
});

test('a reply keeps one labelled line per section', () => {
  expect(bullets(' Caps retries \n\n• Retries uploads\n- Third', true)).toBe(
    '• Since your review: Caps retries\n• Summary: Retries uploads',
  );
  expect(bullets('Retries uploads\nExtra', false)).toBe('• Summary: Retries uploads');
});

test('a summary another session stored is reused without asking Haiku', async ($, on) => {
  const held = store({ repo: worktree, reviews: lists([{ ...awaiting, summary: null }]) });
  let asked = 0;
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  const shared = sharedStore(on);
  on('process.run', (_, e) => {
    if (isSearch(e.argv))
      shared.set('review-bullets-3', { value: { [summaryKey(awaiting)]: '• From another session' }, version: 1 });
    return { value: { exitCode: 0, stderr: '', stdout: searchOutput } };
  });
  on('model.complete', () => {
    asked += 1;
    return { value: { isAnswered: false } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);

  expect(asked).toBe(0);
  expect(listed(held).me?.[0]?.summary).toBe('• From another session');
});

function searchedPr(number: number, title: string) {
  return {
    author: { login: 'sam' },
    isDraft: false,
    number,
    repository: { nameWithOwner: 'o/api' },
    title,
    updatedAt: awaiting.updatedAt,
    url: `https://github.com/o/api/pull/${number}`,
    viewerSubscription: 'SUBSCRIBED',
  };
}

test('a reply with nothing to show is not asked again until the PR changes, but an API error is', async ($, on) => {
  const { p0 } = JSON.parse(details()).data;
  const held = store({ repo: worktree, reviews: lists([]) });
  const asked: string[] = [];
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on);
  on('process.run', (_, e) => {
    const stdout = ghOutput(e.argv, {
      details: JSON.stringify({ data: { p0, p1: p0 } }),
      search: searched([searchedPr(91, 'Empty reply'), searchedPr(92, 'Overloaded')]),
    });
    return { value: { exitCode: 0, stderr: '', stdout } };
  });
  const usage = { cache_creation_input_tokens: 0, cache_read_input_tokens: 0, input_tokens: 0, output_tokens: 0 };
  on('model.complete', (_, e) => {
    const title = e.prompt.startsWith('Title: Empty reply') ? 'Empty reply' : 'Overloaded';
    asked.push(title);
    return {
      value:
        title === 'Empty reply'
          ? { isAnswered: false, reason: 'empty-reply', usage }
          : { error: 'overloaded', isAnswered: false, reason: 'api-error', status: 529, usage },
    };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);
  await ui.press({ key: 'refresh-reviews' });
  await ticks(10);

  expect(asked.filter((title) => title === 'Empty reply')).toHaveLength(1);
  expect(asked.filter((title) => title === 'Overloaded')).toHaveLength(2);
});

const teamSearch = searched([
  {
    author: { login: 'kim' },
    isDraft: false,
    number: 7,
    repository: { nameWithOwner: 'o/api' },
    title: 'Rename the billing flag',
    updatedAt: awaiting.updatedAt,
    url: 'https://github.com/o/api/pull/7',
    viewerSubscription: 'SUBSCRIBED',
  },
]);

test('a tab loads on its first visit and is not fetched again when switching back', async ($, on) => {
  const held = store({ repo: worktree, reviews: lists([awaiting]) });
  const searches: string[][] = [];
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on, {
    'review-bullets-3': { [`https://github.com/o/api/pull/7@${awaiting.updatedAt}`]: '• Renames a flag' },
  });
  on('process.run', (_, e) => {
    if (isSearch(e.argv)) searches.push(e.argv);
    return { value: { exitCode: 0, stderr: '', stdout: teamSearch } };
  });
  const ui = await $.ui.mount(PANE);

  expect(await ui.find({ label: 'Me 1', type: 'Button' })).toBeTruthy();
  expect(await ui.find({ label: 'Me + teams', type: 'Button' })).toBeTruthy();

  await ui.press({ key: 'review-tab-teams' });
  await ticks(10);
  expect(searches).toHaveLength(1);
  expect(searches[0]).toContain('q=is:pr is:open archived:false review-requested:@me sort:updated-desc');
  await ui.unmount();
  const redrawn = await $.ui.mount(PANE);
  expect(await redrawn.find({ text: /Rename the billing flag/u })).toBeTruthy();
  expect(await redrawn.find({ label: 'Me + teams 1', type: 'Button' })).toBeTruthy();
  expect(listed(held).me?.[0]?.number).toBe(42);

  await redrawn.press({ key: 'review-tab-me' });
  await redrawn.press({ key: 'review-tab-teams' });
  await ticks(10);
  expect(searches).toHaveLength(1);
});

test('Refresh reloads only the tab on screen', async ($, on) => {
  const held = store({ repo: worktree, reviewScope: 'teams', reviews: lists([awaiting], []) });
  const searches: string[][] = [];
  on('env.get', noEnv);
  on('state.get', held.get);
  on('state.set', held.set);
  sharedStore(on);
  on('process.run', (_, e) => {
    if (isSearch(e.argv)) searches.push(e.argv);
    return { value: { exitCode: 1, stderr: '', stdout: '' } };
  });
  const ui = await $.ui.mount(PANE);

  await ui.press({ key: 'refresh-reviews' });
  expect(searches).toHaveLength(1);
  expect(searches[0]).toContain('q=is:pr is:open archived:false review-requested:@me sort:updated-desc');
});

test('an empty tab says so', async ($, on) => {
  on('env.get', noEnv);
  on('state.get', seed({ reviews: lists([], null) }));
  const ui = await $.ui.mount(PANE);
  expect(await ui.find({ text: /Nothing waiting on you here/u })).toBeTruthy();
});

test('a PR whose notifications I turned off is not listed', () => {
  const muted = searched([
    {
      number: 1,
      title: 'Muted',
      updatedAt: awaiting.updatedAt,
      url: 'https://github.com/o/api/pull/1',
      viewerSubscription: 'UNSUBSCRIBED',
    },
    {
      number: 2,
      title: 'Ignored',
      updatedAt: awaiting.updatedAt,
      url: 'https://github.com/o/api/pull/2',
      viewerSubscription: 'IGNORED',
    },
    {
      number: 3,
      title: 'Wanted',
      updatedAt: awaiting.updatedAt,
      url: 'https://github.com/o/api/pull/3',
      viewerSubscription: 'SUBSCRIBED',
    },
  ]);
  expect(parseReviews(muted).map((review) => review.number)).toEqual([3]);
});

test('a stored summary is reused while the PR is unchanged', () => {
  const [review] = parseReviews(searchOutput, { [summaryKey(awaiting)]: 'Cached.' });
  expect(review?.summary).toBe('Cached.');
  expect(parseReviews(searchOutput, {})[0]?.summary).toBe(null);
  expect(parseReviews('not json')).toEqual([]);
});

test('ages read in minutes, hours, then days', () => {
  const at = Date.parse('2026-12-07T10:00:00Z');
  expect(age('2026-12-07T09:55:00Z', at)).toBe('5m');
  expect(age('2026-12-07T07:00:00Z', at)).toBe('3h');
  expect(age('2026-12-04T10:00:00Z', at)).toBe('3d');
});

test('a long diff is cut and marked truncated', () => {
  const prompt = summaryPrompt({ body: '', commits: [], diff: 'x'.repeat(30_000), since: null, title: 'T' });
  expect(prompt).toContain('Diff (truncated)');
  expect(prompt).toContain('(none)');
  expect(prompt.length).toBeLessThan(21_000);
});

test('summaries run a few at a time and all finish', async () => {
  let running = 0;
  let peak = 0;
  const done: number[] = [];
  await inBatches([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async (n) => {
    running += 1;
    peak = Math.max(peak, running);
    await tick();
    running -= 1;
    done.push(n);
  });
  expect(peak).toBe(4);
  expect(done.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

function opening($on: (event: string, hook: (...args: never[]) => unknown) => void) {
  $on('env.get', noEnv);
  $on('ui.panes', () => ({ value: [] }));
  $on('ui.open', () => ({ value: { isPlaced: true } }));
}

test('a refresh that finds nothing new writes nothing, so the pane does not redraw', async ($, on) => {
  const held = store({ changes: [{ added: 1, path: 'a.ts', removed: 0, status: 'M' }], repo: worktree });
  const writes: string[] = [];
  on('state.get', held.get);
  on('state.set', (_, e) => {
    writes.push(e.key);
    return held.set(_, e);
  });
  on(
    'process.run',
    machine(() => ({ value: { exitCode: 1, stderr: '', stdout: '' } })),
  );
  const seen = quietRepo(on as never);
  opening(on as never);

  await $.command.run({ args: '', command: 'session-pane' });
  await settled();
  expect(seen.diffs).toBe(1);
  expect(writes).toEqual([]);
});

test('the uncommitted changes land without waiting for GitHub', async ($, on) => {
  const held = store({ repo: worktree });
  on('state.get', held.get);
  on('state.set', held.set);
  const github = deferred<unknown>();
  on(
    'process.run',
    machine(async () => github.promise),
  );
  quietRepo(on as never);
  opening(on as never);

  await $.command.run({ args: '', command: 'session-pane' });
  await settled();
  expect(held.held.get('changes')?.value).toEqual([{ added: 1, path: 'a.ts', removed: 0, status: 'M' }]);
  github.resolve({ value: { exitCode: 1, stderr: '', stdout: '' } });
  await settled();
});

test("a new branch clears the last branch's PR before GitHub answers", async ($, on) => {
  const held = store({
    pr: { shape: 'pr-2', value: { number: 7, state: 'OPEN', title: 'Old', url: 'u' } },
    repo: { ...worktree, branch: 'old' },
  });
  on('state.get', held.get);
  on('state.set', held.set);
  const github = deferred<unknown>();
  on(
    'process.run',
    machine(async () => github.promise),
  );
  quietRepo(on as never);
  opening(on as never);

  await $.command.run({ args: '', command: 'session-pane' });
  await settled();
  expect(held.held.get('repo')?.value).toMatchObject({ branch: 'x' });
  expect(held.held.get('pr')?.value).toEqual({ shape: 'pr-2', value: null });
  github.resolve({ value: { exitCode: 1, stderr: '', stdout: '' } });
  await settled();
});

test('a turn while the pane is hidden refreshes it once it is drawn', async ($, on) => {
  const held = store({ repo: worktree });
  on('state.get', held.get);
  on('state.set', held.set);
  on(
    'process.run',
    machine(() => ({ value: { exitCode: 1, stderr: '', stdout: '' } })),
  );
  const seen = quietRepo(on as never);
  opening(on as never);
  on('turn.complete', () => ({ text: '' }));
  on('clock.after', () => ({ value: undefined }));

  await $.turn.complete({ answer: '', durationMs: 0, isAborted: false, reason: 'answer', turnId: 't' });
  await settled();
  expect(seen.diffs).toBe(0);

  const ui = await $.ui.mount(PANE);
  await settled();
  expect(seen.diffs).toBe(1);
  expect(held.held.get('changes')?.value).toEqual([{ added: 1, path: 'a.ts', removed: 0, status: 'M' }]);
  await ui.unmount();
});
