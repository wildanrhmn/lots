import { bls12_381 as bls } from '@noble/curves/bls12-381.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

export interface Chain {
  hash: string;
  /** Compressed G2 public key, hex. */
  publicKey: string;
  /** Unix seconds of round 1. */
  genesis: number;
  period: number;
}

/** drand's quicknet chain: a round every 3 seconds, signatures on G1. */
export const QUICKNET: Chain = {
  hash: '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971',
  publicKey:
    '83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a',
  genesis: 1692803367,
  period: 3,
};

export const DST = 'BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_';

/** Public HTTP relays run by the League of Entropy members. */
export const RELAYS = ['https://api.drand.sh', 'https://drand.cloudflare.com'];

export interface Round {
  round: number;
  randomness: string;
  signature: string;
}

/** The last round published at `unixSeconds`, or 0 before genesis. */
export function roundAt(unixSeconds: number, chain = QUICKNET): number {
  if (unixSeconds < chain.genesis) return 0;
  return Math.floor((unixSeconds - chain.genesis) / chain.period) + 1;
}

/** When `round` is published, in unix seconds. */
export function timeOf(round: number, chain = QUICKNET): number {
  return chain.genesis + Math.max(round - 1, 0) * chain.period;
}

/** Fetches a round from the first relay that answers. */
export async function fetchRound(
  round: number | 'latest',
  {
    chain = QUICKNET,
    relays = RELAYS,
    signal,
    verify = true,
  }: { chain?: Chain; relays?: string[]; signal?: AbortSignal; verify?: boolean } = {},
): Promise<Round> {
  let last: unknown;
  for (const relay of relays) {
    try {
      const res = await fetch(`${relay}/${chain.hash}/public/${round}`, { signal });
      if (!res.ok) throw new Error(`${relay} answered ${res.status}`);
      const body = (await res.json()) as Round;
      if (verify && !verifyRound(body, chain)) throw new Error(`${relay} sent an invalid signature for round ${body.round}`);
      return body;
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error('No drand relay answered');
}

function message(round: number): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, BigInt(round));
  return sha256(b);
}

/**
 * Checks a round on its own: the signature against the chain's public key,
 * and the randomness as sha256 of the signature. Needs nothing but the round.
 */
export function verifyRound(r: Round, chain = QUICKNET): boolean {
  try {
    const sig = bls.G1.Point.fromHex(r.signature);
    const pk = bls.G2.Point.fromHex(chain.publicKey);
    const point = bls.shortSignatures.hash(message(r.round), DST);
    if (!bls.shortSignatures.verify(sig, point, pk)) return false;
    return bytesToHex(sha256(hexToBytes(r.signature))) === r.randomness.toLowerCase();
  } catch {
    return false;
  }
}

/** The signature as the contract takes it: an uncompressed G1 point (96 bytes). */
export function uncompressed(signature: string): Uint8Array {
  return bls.G1.Point.fromHex(signature).toBytes(false);
}
