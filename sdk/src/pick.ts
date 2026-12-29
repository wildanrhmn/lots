import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';

// Mirrors contracts/lots/src/pick.rs. fixtures/pick-vectors.json is checked
// by both, so the browser and the contract agree on every draw.

const U64 = 1n << 64n;

function be(value: bigint, bytes: number): Uint8Array {
  const out = new Uint8Array(bytes);
  for (let i = bytes - 1; i >= 0; i--) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return out;
}

/** Per-draw seed: sha256(randomness || draw id as u64 big-endian). */
export function seed(randomness: Uint8Array, drawId: bigint | number): Uint8Array {
  return sha256(concatBytes(randomness, be(BigInt(drawId), 8)));
}

/** `k` distinct positions out of `n`, in draw order. */
export function pick(seed: Uint8Array, n: number, k: number): number[] {
  let counter = 0n;
  const below = (m: number): number => {
    const mm = BigInt(m);
    const reject = U64 % mm;
    for (;;) {
      const h = sha256(concatBytes(seed, be(counter, 4)));
      counter++;
      let x = 0n;
      for (let i = 0; i < 8; i++) x = (x << 8n) | BigInt(h[i]);
      if (x >= reject) return Number(x % mm);
    }
  };
  const moved = new Map<number, number>();
  const out: number[] = [];
  for (let i = 0; i < Math.min(k, n); i++) {
    const j = i + below(n - i);
    const atJ = moved.get(j) ?? j;
    const atI = moved.get(i) ?? i;
    moved.set(j, atI);
    out.push(atJ);
  }
  return out;
}
