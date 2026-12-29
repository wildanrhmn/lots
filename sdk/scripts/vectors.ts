// Writes fixtures/pick-vectors.json from the real rounds in fixtures/rounds.jsonl.
import { readFileSync, writeFileSync } from 'node:fs';
import { hexToBytes } from '@noble/hashes/utils.js';
import { pick, seed } from '../src/pick.ts';

const rounds = readFileSync(new URL('../../fixtures/rounds.jsonl', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));

const shapes: [number, number][] = [[1, 1], [2, 1], [3, 3], [10, 1], [10, 10], [120, 3], [1000, 25], [10000, 100], [7, 5]];
const vectors = rounds.flatMap((r, i) =>
  shapes.map(([n, k], j) => {
    const id = i * 100 + j + 1;
    return { randomness: r.randomness, id, n, k, winners: pick(seed(hexToBytes(r.randomness), id), n, k) };
  }),
);
writeFileSync(new URL('../../fixtures/pick-vectors.json', import.meta.url), '[\n' + vectors.map((v) => ' ' + JSON.stringify(v)).join(',\n') + '\n]\n');
console.log(`wrote ${vectors.length} vectors`);
