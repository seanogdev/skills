#!/usr/bin/env node
// Rate reach and proof with TypeSafe's Jev, a fast classification model, and read the verdict off the table.
// Without TYPESAFE_API_KEY, or when the call fails, it prints why and the agent rates the change itself.
// Usage: rate.ts <reach.json> <diff file> [what the change is for]   (prints JSON)

import { readFileSync } from 'node:fs';

import { verdictFor } from './lib.ts';
import type { Proof, Reach } from './lib.ts';

const URL_DEFAULT = 'https://api.typesafe.ai/v1/systemone';
const DIFF_CHARS = 40_000;
// Below this, Jev's answer is spread across options, so the agent settles that scale itself.
const SURE = 0.5;

interface ChoiceAnswer {
  choice: string;
  confidence: number;
}

interface Answers {
  model: string;
  answers: { reach: ChoiceAnswer; proof: ChoiceAnswer; visible: { noul: number }; sensitive: { noul: number } };
}

const QUESTIONS = {
  proof: {
    criteria: {
      partly:
        'Tests check the logic but not how it renders, or the screen the change is for but not the other places that use it.',
      proven:
        'A test renders or drives the changed behaviour through what a user acts on (a component, end-to-end or visual snapshot test) and asserts the result, including in the other places that use it.',
      unproven: 'No test observes the change, or it changes how something looks and nothing captures that.',
    },
    instructions: 'Do the tests in this change and the tests that import the changed files show what a user would see?',
    type: 'choice',
  },
  reach: {
    criteria: {
      'app-wide':
        'Screens across features or every screen: a shared file with users in several areas, a design-system component, a layout, a global style or token, routing, auth, a store several features read, app config or a dependency bump.',
      'one feature': 'A few screens in one area of the app. The users of the changed files sit in one feature folder.',
      'this screen':
        'Only the screen or component the change is for. Its files have no users, or users only inside that screen.',
    },
    instructions:
      'Where could a mistake in this change show up for a user? Judge from what uses the changed files (the reach facts), not from the size of the diff. Take the widest reach of any changed file.',
    type: 'choice',
  },
  sensitive: {
    instructions:
      'Does the change touch money, permissions, personal data, or something a user cannot undo, such as a delete or a send?',
    type: 'noul',
  },
  visible: {
    instructions:
      'Does the change alter anything a person sees or does in the running app? Scripts, tests, docs and server code no screen calls do not.',
    type: 'noul',
  },
};

function fallback(reason: string): never {
  console.log(JSON.stringify({ provider: null, reason }, null, 2));
  process.exit(0);
}

function readState(reachFile: string, diffFile: string, intent: string) {
  const diff = readFileSync(diffFile, 'utf8');
  return {
    diff: diff.length > DIFF_CHARS ? `${diff.slice(0, DIFF_CHARS)}\n[diff cut at ${DIFF_CHARS} characters]` : diff,
    intent,
    reach: JSON.parse(readFileSync(reachFile, 'utf8')) as unknown,
  };
}

async function askJev(key: string, state: unknown): Promise<Answers> {
  const model = process.env.SRISK_JEV_MODEL ?? 'jev-latest';
  try {
    const response = await fetch(process.env.TYPESAFE_API_URL ?? URL_DEFAULT, {
      body: JSON.stringify({ model, questions: QUESTIONS, state }),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      method: 'POST',
    });
    if (!response.ok) fallback(`Jev answered HTTP ${response.status}`);
    return (await response.json()) as Answers;
  } catch (error) {
    return fallback(`Jev could not be reached: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function summary(body: Answers) {
  const { reach, proof, visible, sensitive } = body.answers;
  const isVisible = visible.noul >= 0.5;
  const isSensitive = sensitive.noul >= 0.5;
  return {
    model: body.model,
    proof: { confidence: proof.confidence, rating: proof.choice },
    provider: 'jev',
    reach: { confidence: reach.confidence, rating: reach.choice },
    sensitive: isSensitive,
    unsure: [reach.confidence < SURE && 'reach', proof.confidence < SURE && 'proof'].filter(Boolean),
    verdict: isVisible ? verdictFor(reach.choice as Reach, proof.choice as Proof, isSensitive) : 'skip',
    visible: isVisible,
  };
}

async function main(): Promise<void> {
  const [reachFile, diffFile, intent = ''] = process.argv.slice(2);
  if (reachFile === undefined || diffFile === undefined) {
    console.error('rate.ts: usage: rate.ts <reach.json> <diff file> [what the change is for]');
    process.exit(1);
  }
  const key = process.env.TYPESAFE_API_KEY;
  if (!key) fallback('TYPESAFE_API_KEY is not set');
  const body = await askJev(key, readState(reachFile, diffFile, intent));
  console.log(JSON.stringify(summary(body), null, 2));
}

await main();
