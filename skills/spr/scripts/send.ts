#!/usr/bin/env node
// Send a PR body: publish its artifacts, link them in the body, upload every image the body references, then
// read the body back and check that nothing local or from gh is left in it.
// Usage: send.ts <PR URL> --body-file <file> [--title <title>] [--artifact '<report>#<name>']...
// Link an artifact in the body as [text](artifact:<name>). Exits 1 when the body on GitHub has a problem.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  bodyProblems,
  canPublishArtifacts,
  errText,
  fillArtifactLinks,
  gh,
  ghOutput,
  isOnDisk,
  localRefs,
  newestByName,
} from './lib.ts';
import type { Listed } from './lib.ts';

const USAGE = "usage: send.ts <PR URL> --body-file <file> [--title <title>] [--artifact '<report>#<name>']...";

function die(message: string): never {
  console.error(`send.ts: ${message}`);
  process.exit(1);
}

// Each file a document references by a local path, as gh --attach arguments. A path to a missing file would
// stay in the document, where it is a broken link and can show a home folder.
function attachments(file: string, text: string): string[] {
  const folder = path.dirname(path.resolve(file));
  return localRefs(text).flatMap((ref) => {
    const resolved = path.resolve(folder, ref);
    if (existsSync(resolved)) return ['--attach', resolved];
    if (isOnDisk(ref)) die(`${file} references ${ref}, and no file is there: fix the path, or link its full URL`);
    return [];
  });
}

async function publishArtifacts(pr: string, artifacts: string[], draft: string): Promise<Map<string, string>> {
  const hasLinks = fillArtifactLinks(draft, new Map()).missing.length > 0;
  if (artifacts.length === 0 && !hasLinks) return new Map();
  if (!(await canPublishArtifacts())) {
    die('gh pr-artifact is not installed: summarise each report in the body instead');
  }
  await Promise.all(
    artifacts.map(async (artifact) => {
      const [file = ''] = artifact.split('#');
      if (!existsSync(file)) die(`--artifact: no file at ${file}`);
      const images = /\.html?$/iu.test(file) ? [] : attachments(file, readFileSync(file, 'utf8'));
      await gh(['pr-artifact', 'publish', pr, artifact, ...images]);
    }),
  );
  const listed = JSON.parse(await gh(['pr-artifact', 'list', pr, '--json', 'name,updatedAt,url'])) as Listed[];
  return newestByName(listed);
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      artifact: { multiple: true, type: 'string' },
      'body-file': { type: 'string' },
      title: { type: 'string' },
    },
  });
  const [pr] = positionals;
  const bodyFile = values['body-file'];
  if (!pr || !bodyFile) die(USAGE);
  const draft = existsSync(bodyFile) ? readFileSync(bodyFile, 'utf8') : '';
  if (draft.trim() === '') die(`--body-file: ${bodyFile} is missing or empty`);
  const [hint] = ghOutput(draft);
  if (hint !== undefined)
    die(`${bodyFile} holds gh output (${hint}): read the body with stderr discarded and write it again`);

  const attached = attachments(bodyFile, draft);
  const links = await publishArtifacts(pr, values.artifact ?? [], draft);
  const { body, missing } = fillArtifactLinks(draft, links);
  if (missing.length > 0)
    die(`no artifact on the PR is named ${missing.join(' or ')}: pass its report as --artifact '<report>#<name>'`);

  // gh resolves the body's paths against the body file's folder, so the filled copy sits beside it.
  const sent = path.join(path.dirname(path.resolve(bodyFile)), `.${path.basename(bodyFile)}.send`);
  writeFileSync(sent, body);
  try {
    const title = values.title ? ['--title', values.title] : [];
    await gh(['pr', 'edit', pr, ...title, '--body-file', sent, ...attached]);
  } finally {
    rmSync(sent, { force: true });
  }

  const onGitHub = JSON.parse(await gh(['pr', 'view', pr, '--json', 'body,url'])) as { body: string; url: string };
  const problems = bodyProblems(onGitHub.body);
  console.log(JSON.stringify({ artifacts: Object.fromEntries(links), problems, url: onGitHub.url }, undefined, 2));
  if (problems.length > 0) process.exit(1);
} catch (error) {
  die(errText(error));
}
