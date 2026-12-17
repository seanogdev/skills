/* eslint-disable import/no-relative-parent-imports -- tests live outside the skill folder */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { area, importStem, isShared, isTest, pointsAt, verdictFor } from '../skills/srisk/scripts/lib.ts';

import git from './git.ts';

const REACH = path.resolve('skills/srisk/scripts/reach.ts');
const RATE = path.resolve('skills/srisk/scripts/rate.ts');
async function rate(args: string[], env: Record<string, string>): Promise<string> {
  const child = spawn('node', [RATE, ...args], { env: { ...process.env, ...env } });
  let out = '';
  child.stdout.on('data', (chunk: Buffer) => {
    out += chunk.toString();
  });
  await once(child, 'close');
  return out;
}

test('importStem is the file name without its extension, or the folder name for an index file', () => {
  assert.equal(importStem('src/components/Button.vue'), 'Button');
  assert.equal(importStem('src/components/Button/index.ts'), 'Button');
  assert.equal(importStem('index.ts'), 'index');
});

test('pointsAt resolves a relative specifier and matches an alias by its last two parts', () => {
  assert.equal(pointsAt('./lib.ts', 'skills/a/scripts/x.ts', 'skills/a/scripts/lib.ts'), true);
  assert.equal(pointsAt('./lib.ts', 'skills/b/scripts/x.ts', 'skills/a/scripts/lib.ts'), false);
  assert.equal(pointsAt('../Button', 'src/pages/Home.vue', 'src/Button/index.ts'), true);
  assert.equal(pointsAt('@/components/Button', 'src/pages/Home.vue', 'src/components/Button.vue'), true);
  assert.equal(pointsAt('@/forms/Button', 'src/pages/Home.vue', 'src/components/Button.vue'), false);
});

test('isShared, isTest and area place a file', () => {
  assert.equal(isShared('src/components/Button.vue'), true);
  assert.equal(isShared('src/styles/tokens.css'), true);
  assert.equal(isShared('src/features/reports/Chart.vue'), false);
  assert.equal(isTest('src/Button.spec.ts'), true);
  assert.equal(isTest('tests/a.ts'), true);
  assert.equal(isTest('src/Button.vue'), false);
  assert.equal(area('src/features/reports/Chart.vue'), 'src/features');
  assert.equal(area('a.ts'), '.');
});

function put(dir: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), text);
}

test('reach.ts counts the files that use each changed file, with their areas and tests', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'srisk-'));
  try {
    git(dir, 'init', '-q', '-b', 'main');
    put(dir, 'src/components/Button.vue', '<button />\n');
    put(dir, 'src/features/reports/Chart.vue', "import Button from '@/components/Button.vue';\n");
    put(dir, 'src/features/billing/Pay.vue', "import Button from '../../components/Button.vue';\n");
    put(dir, 'src/features/billing/Other.vue', "import Button from './Button.vue';\n");
    put(dir, 'src/components/Button.spec.ts', "import Button from './Button.vue';\n");
    put(dir, 'README.md', "See './components/Button.vue'.\n");
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'base');
    git(dir, 'switch', '-q', '-c', 'feature');
    put(dir, 'src/components/Button.vue', '<button class="big" />\n');
    const out = JSON.parse(execFileSync('node', [REACH, 'main'], { cwd: dir, encoding: 'utf8' })) as {
      files: { path: string; shared: boolean; users: number; areas: string[]; tests: string[] }[];
    };
    assert.deepEqual(
      out.files.map((f) => [f.path, f.shared, f.users, f.areas.toSorted(), f.tests]),
      [['src/components/Button.vue', true, 2, ['src/features'], ['src/components/Button.spec.ts']]],
    );
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('verdictFor reads the table, and moves a sensitive change one cell toward QA', () => {
  assert.equal(verdictFor('this screen', 'partly', false), 'skip');
  assert.equal(verdictFor('this screen', 'partly', true), 'screenshot');
  assert.equal(verdictFor('one feature', 'unproven', false), 'QA');
  assert.equal(verdictFor('app-wide', 'proven', false), 'screenshot');
  assert.equal(verdictFor('app-wide', 'unproven', true), 'QA');
});

function inputs(): { dir: string; reach: string; diff: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'srisk-rate-'));
  writeFileSync(path.join(dir, 'reach.json'), '{"files":[]}');
  writeFileSync(path.join(dir, 'diff.patch'), '+<button class="big" />');
  return { diff: path.join(dir, 'diff.patch'), dir, reach: path.join(dir, 'reach.json') };
}

test('rate.ts hands the rating back to the agent when no TypeSafe key is set', async () => {
  const { dir, reach, diff } = inputs();
  try {
    const stdout = await rate([reach, diff], { TYPESAFE_API_KEY: '' });
    assert.deepEqual(JSON.parse(stdout), { provider: null, reason: 'TYPESAFE_API_KEY is not set' });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test('rate.ts asks Jev and reads the verdict off its ratings, flagging a split answer', async () => {
  const { dir, reach, diff } = inputs();
  let request: { model: string; questions: Record<string, unknown>; state: { intent: string } } | undefined;
  const server = createServer((req, res) => {
    let text = '';
    req.on('data', (chunk: Buffer) => {
      text += chunk.toString();
    });
    req.on('end', () => {
      request = JSON.parse(text) as typeof request;
      res.setHeader('content-type', 'application/json');
      res.end(
        JSON.stringify({
          answers: {
            proof: { choice: 'partly', confidence: 0.3 },
            reach: { choice: 'app-wide', confidence: 0.9 },
            sensitive: { noul: 0.1 },
            visible: { noul: 0.95 },
          },
          model: 'jev-1.14.0',
        }),
      );
    });
  });
  await once(server.listen(0), 'listening');
  const { port } = server.address() as { port: number };
  try {
    const stdout = await rate([reach, diff, 'bigger buttons'], {
      TYPESAFE_API_KEY: 'k',
      TYPESAFE_API_URL: `http://127.0.0.1:${port}`,
    });
    const out = JSON.parse(stdout) as { provider: string; verdict: string; unsure: string[]; model: string };
    assert.equal(out.provider, 'jev');
    assert.equal(out.model, 'jev-1.14.0');
    assert.equal(out.verdict, 'QA');
    assert.deepEqual(out.unsure, ['proof']);
    assert.equal(request?.model, 'jev-latest');
    assert.equal(request?.state.intent, 'bigger buttons');
    assert.deepEqual(Object.keys(request?.questions ?? {}).toSorted(), ['proof', 'reach', 'sensitive', 'visible']);
  } finally {
    server.close();
    rmSync(dir, { force: true, recursive: true });
  }
});

test('rate.ts hands the rating back to the agent when Jev refuses the call, such as when the credit runs out', async () => {
  const { dir, reach, diff } = inputs();
  const server = createServer((_req, res) => {
    res.statusCode = 402;
    res.end('{}');
  });
  await once(server.listen(0), 'listening');
  const { port } = server.address() as { port: number };
  try {
    const stdout = await rate([reach, diff], { TYPESAFE_API_KEY: 'k', TYPESAFE_API_URL: `http://127.0.0.1:${port}` });
    assert.deepEqual(JSON.parse(stdout), { provider: null, reason: 'Jev answered HTTP 402' });
  } finally {
    server.close();
    rmSync(dir, { force: true, recursive: true });
  }
});
