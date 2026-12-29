import { readFileSync } from 'node:fs';
import { bytesToHex } from '@noble/hashes/utils.js';
import { describe, expect, it } from 'vitest';
import { QUICKNET, roundAt, timeOf, uncompressed, verifyRound, type Round } from '../src/drand.ts';

const rounds: Round[] = readFileSync(new URL('../../fixtures/rounds.jsonl', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));

describe('verifyRound', () => {
  it('accepts real quicknet rounds', () => {
    for (const r of rounds) expect(verifyRound(r), `round ${r.round}`).toBe(true);
  });

  it('rejects a signature moved to another round', () => {
    expect(verifyRound({ ...rounds[0], round: rounds[1].round })).toBe(false);
  });

  it('rejects randomness that is not sha256 of the signature', () => {
    expect(verifyRound({ ...rounds[0], randomness: rounds[1].randomness })).toBe(false);
  });

  it('rejects garbage', () => {
    expect(verifyRound({ ...rounds[0], signature: 'abcd' })).toBe(false);
  });
});

describe('timing', () => {
  it('matches the contract', () => {
    expect(roundAt(QUICKNET.genesis - 1)).toBe(0);
    expect(roundAt(QUICKNET.genesis)).toBe(1);
    expect(roundAt(QUICKNET.genesis + 3)).toBe(2);
    expect(timeOf(35_246_491)).toBe(QUICKNET.genesis + 35_246_490 * 3);
    expect(roundAt(timeOf(35_246_491))).toBe(35_246_491);
  });
});

describe('uncompressed', () => {
  it('gives the 96-byte point the beacon takes, x unchanged', () => {
    const r = rounds[3];
    const u = uncompressed(r.signature);
    expect(u.length).toBe(96);
    const x = bytesToHex(u.slice(0, 48));
    // compressed = x with the flag bits set in the top byte
    expect(x.slice(2)).toBe(r.signature.slice(2));
    expect(u[0] & 0xe0).toBe(0);
  });
});
