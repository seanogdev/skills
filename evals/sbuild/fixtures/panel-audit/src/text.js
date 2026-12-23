import { readFileSync } from 'node:fs';

const strings = JSON.parse(readFileSync(new URL('../text/en.json', import.meta.url), 'utf8'));

export const text = (key) => strings[key];
