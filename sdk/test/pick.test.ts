import { readFileSync } from 'node:fs';
import { hexToBytes } from '@noble/hashes/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { describe, expect, it } from 'vitest';
import { pick, seed } from '../src/pick.ts';

const vectors: { randomness: string; id: number; n: number; k: number; winners: number[] }[] = JSON.parse(
  readFileSync(new URL('../../fixtures/pick-vectors.json', import.meta.url), 'utf8'),
);

describe('pick', () => {
  it('reproduces the shared vectors (also checked by the contract)', () => {
    for (const v of vectors) expect(pick(seed(hexToBytes(v.randomness), v.id), v.n, v.k)).toEqual(v.winners);
  });

  it('returns distinct positions in range, and a full order when k = n', () => {
    const s = seed(new Uint8Array(32), 1);
    const p = pick(s, 50, 50);
    expect(new Set(p).size).toBe(50);
    expect([...p].sort((a, b) => a - b)).toEqual([...Array(50).keys()]);
    expect(pick(s, 3, 10)).toHaveLength(3);
    expect(pick(s, 0, 5)).toEqual([]);
  });

  it('is uniform', () => {
    const counts = new Array(6).fill(0);
    for (let i = 0; i < 6000; i++) counts[pick(sha256(new Uint8Array([i >> 8, i & 255])), 6, 1)[0]]++;
    for (const c of counts) {
      expect(c).toBeGreaterThan(880);
      expect(c).toBeLessThan(1120);
    }
  });
});
