#!/usr/bin/env node

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

import { EXTENSIONS, render, scanSource } from './lib.ts';
import type { Hit } from './lib.ts';

const USAGE = `scan.ts — list candidate LLM UI smells in front-end source files.

Every hit is a candidate for review, not a verdict.

Usage:
  scan.ts [--json] [path ...]   # files or directories; default: .
  scan.ts --help

Skips hidden folders, node_modules, dist, build, out, coverage and vendor.`;

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'vendor']);

function* files(path: string): Generator<string> {
  if (!statSync(path).isDirectory()) {
    yield path;
    return;
  }
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && !SKIP_DIRS.has(entry.name)) yield* files(child);
    } else if (EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      yield child;
    }
  }
}

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(USAGE);
  process.exit(0);
}
const json = args.includes('--json');
const unknown = args.find((arg) => arg.startsWith('--') && arg !== '--json');
if (unknown) {
  console.error(`scan.ts: unknown option: ${unknown}\n\n${USAGE}`);
  process.exit(2);
}
const roots = args.filter((arg) => !arg.startsWith('--'));

const hits: Hit[] = [];
for (const root of roots.length > 0 ? roots : ['.']) {
  try {
    for (const file of files(root)) hits.push(...scanSource(file, readFileSync(file, 'utf8')));
  } catch (error) {
    console.error(`scan.ts: cannot read ${root}: ${(error as Error).message}`);
    process.exit(2);
  }
}

process.stdout.write(json ? `${JSON.stringify(hits, undefined, 2)}\n` : render(hits));
