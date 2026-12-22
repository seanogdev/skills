#!/usr/bin/env node
// Read what a PR body needs before it is written: the PR, its base, the repository's PR template and glossary,
// and whether gh can publish PR artifacts.
// Usage: gather.ts [PR number or URL]   (defaults to the current branch's PR)

import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';

import { attempt, canPublishArtifacts, errText, gh, git, GLOSSARIES, TEMPLATE_DIRS, TEMPLATES } from './lib.ts';

interface Pr {
  baseRefName: string;
  body: string;
  headRefName: string;
  headRefOid: string;
  number: number;
  title: string;
  url: string;
}

async function readPr(target: string | undefined): Promise<Pr | null> {
  try {
    return JSON.parse(
      await gh([
        'pr',
        'view',
        ...(target ? [target] : []),
        '--json',
        'baseRefName,body,headRefName,headRefOid,number,title,url',
      ]),
    ) as Pr;
  } catch (error) {
    if (!target && /no pull requests found/iu.test(errText(error))) return null;
    throw error;
  }
}

async function defaultBranch(): Promise<string> {
  const originHead = await attempt(async () => git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']));
  if (originHead) return originHead.replace(/^origin\//u, '');
  return gh(['repo', 'view', '--json', 'defaultBranchRef', '--jq', '.defaultBranchRef.name']);
}

// The checkout can be ahead of its own PR, but it says nothing about a PR of another branch.
async function headOf(pr: Pr | null): Promise<string> {
  if (!pr || pr.headRefName === (await git(['branch', '--show-current']))) return 'HEAD';
  await attempt(async () => git(['fetch', '--quiet', 'origin', `refs/pull/${pr.number}/head`]));
  return pr.headRefOid;
}

function templates(top: string): { path: string; text: string }[] {
  const files = TEMPLATES.filter((file) => existsSync(path.join(top, file)));
  const inDirs = TEMPLATE_DIRS.filter((dir) => existsSync(path.join(top, dir))).flatMap((dir) =>
    readdirSync(path.join(top, dir))
      .filter((file) => /\.(?:md|txt)$/iu.test(file))
      .map((file) => path.join(dir, file)),
  );
  // On a case-insensitive disk two names in TEMPLATES can be one file, so each is named as the disk has it.
  const root = realpathSync.native(top);
  const named = [...files, ...inDirs].map((file) => path.relative(root, realpathSync.native(path.join(top, file))));
  return [...new Set(named)].map((file) => ({ path: file, text: readFileSync(path.join(root, file), 'utf8') }));
}

try {
  const target = process.argv.at(2);
  if (target === '-h' || target === '--help') {
    console.log('Usage: gather.ts [PR number or URL]');
    process.exit(0);
  }
  const [pr, top, artifacts] = await Promise.all([
    readPr(target),
    git(['rev-parse', '--show-toplevel']),
    canPublishArtifacts(),
  ]);
  const base = pr?.baseRefName ?? (await defaultBranch());
  await attempt(async () => git(['fetch', '--quiet', 'origin', base]));
  const head = await headOf(pr);
  const remoteBase = await attempt(async () => git(['rev-parse', '--verify', '--quiet', `origin/${base}`]));
  console.log(
    JSON.stringify(
      {
        artifacts,
        base,
        glossary: GLOSSARIES.find((file) => existsSync(path.join(top, file))) ?? null,
        pr: pr && { body: pr.body, number: pr.number, title: pr.title, url: pr.url },
        range: `${remoteBase ? 'origin/' : ''}${base}...${head}`,
        templates: templates(top),
      },
      undefined,
      2,
    ),
  );
} catch (error) {
  console.error(`gather.ts: ${errText(error)}`);
  process.exit(1);
}
