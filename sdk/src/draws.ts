import { Buffer } from 'buffer';
import { SorobanDataBuilder } from '@stellar/stellar-sdk';
import { hexToBytes, bytesToHex } from '@noble/hashes/utils.js';
import { Client as LotsClient, type Draw, type Entrant } from './contracts/lots.ts';
import { fetchRound, roundAt, timeOf, uncompressed, verifyRound, type Round } from './drand.ts';
import { pick, seed } from './pick.ts';
import type { Network } from './networks.ts';

/** Must match MIN_GAP in the contract. */
export const MIN_GAP = 60;

export interface Signer {
  publicKey: string;
  signTransaction: (xdr: string, opts?: { networkPassphrase?: string }) => Promise<{ signedTxXdr: string }>;
}

export function lots(network: Network, signer?: Signer): LotsClient {
  return new LotsClient({
    contractId: network.lots,
    rpcUrl: network.rpcUrl,
    networkPassphrase: network.passphrase,
    publicKey: signer?.publicKey,
    signTransaction: signer?.signTransaction,
  });
}

/** The first round published at least MIN_GAP seconds after `closesAt`. */
export function roundFor(closesAt: number): number {
  const r = roundAt(closesAt + MIN_GAP);
  return timeOf(r) >= closesAt + MIN_GAP ? r : r + 1;
}

// When a prize transfer fails inside `draw`, the rolled-back write isn't counted
// by simulation but is by the network (seen on testnet: 1,592 bytes used vs
// 1,484 simulated). Draws get headroom so a failed payout can't sink the tx.
const EXTRA_WRITE_BYTES = 4096;
const EXTRA_RESOURCE_FEE = 10_000n;

/** Fetches the draw's round from drand and builds the `draw` call. */
export async function runDraw(client: LotsClient, draw: Pick<Draw, 'id' | 'round'>) {
  const r = await fetchRound(Number(draw.round));
  const tx = await client.draw({ id: draw.id, signature: Buffer.from(uncompressed(r.signature)) });
  const json = JSON.parse(tx.toJSON());
  const sim = new SorobanDataBuilder(json.simulationTransactionData).build();
  json.simulationTransactionData = new SorobanDataBuilder(sim)
    .setResources(sim.resources.instructions, sim.resources.diskReadBytes, sim.resources.writeBytes + EXTRA_WRITE_BYTES)
    .setResourceFee(sim.resourceFee + EXTRA_RESOURCE_FEE)
    .build()
    .toXDR('base64');
  return client.fromJSON.draw(JSON.stringify(json));
}

export interface Check {
  /** drand's signature checks out against the chain's public key. */
  signature: boolean;
  /** The contract used that round's randomness. */
  randomness: boolean;
  /** Re-running the selection here gives the same winners. */
  winners: boolean;
  round: Round;
  expected: number[];
}

/**
 * Re-checks a drawn draw without trusting the contract's result: fetches the
 * round from drand, verifies it, and repeats the selection locally.
 */
export async function verifyDraw(draw: Draw, onChainWinners: number[]): Promise<Check> {
  const round = await fetchRound(Number(draw.round));
  const expected = pick(seed(hexToBytes(round.randomness), draw.id), draw.entrants, draw.winners);
  const stored = draw.randomness ? bytesToHex(Uint8Array.from(draw.randomness)) : '';
  return {
    signature: verifyRound(round),
    randomness: stored === round.randomness,
    winners: expected.length === onChainWinners.length && expected.every((w, i) => w === onChainWinners[i]),
    round,
    expected,
  };
}

export function entrantLabel(e: Entrant): string {
  return e.values[0];
}
