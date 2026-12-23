import { parseFile } from './parse.js';

export function latestHeight(text) {
  return parseFile(text).at(-1).metres;
}
