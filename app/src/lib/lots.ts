import { LotsContract, lots, type Signer } from '@lots/sdk';
import type { Wallet } from './wallet';
import { NETWORK } from './config';

export type Draw = LotsContract.Draw;
export type Entrant = LotsContract.Entrant;

export const reader = lots(NETWORK);

export function writer(wallet: Wallet) {
  return lots(NETWORK, { publicKey: wallet.address, signTransaction: wallet.signTransaction } as Signer);
}

const MESSAGES: Record<number, string> = {
  1: 'There is no draw with that number.',
  2: 'This draw is already finished or cancelled.',
  3: 'Entries for this draw have closed.',
  4: 'Entries are still open, so the draw can’t run yet.',
  5: 'Give the draw a title of up to 80 characters.',
  6: 'Choose between 1 and 100 winners (25 when there is a prize).',
  7: 'Pick a closing time in the future, at most 60 days away.',
  8: 'The drand round must come at least a minute after entries close.',
  9: 'The prize per winner must be more than zero.',
  10: 'Prizes need entrants with wallets, so they can be paid.',
  11: 'This draw takes a different kind of entry.',
  12: 'This account is already in the draw.',
  13: 'This draw is full (10,000 entrants).',
  14: 'Each name must be between 1 and 64 characters.',
  15: 'drand hasn’t published this round yet.',
  16: 'The drand round must come within a day of entries closing.',
  17: 'There is nothing to claim for this account.',
  18: 'Winners have 30 days to claim before prizes can be taken back.',
};

/** Turns contract and wallet failures into a sentence for the person using the app. */
export function explain(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const code = text.match(/Error\(Contract, #(\d+)\)/);
  if (code && MESSAGES[Number(code[1])]) return MESSAGES[Number(code[1])];
  if (/reject|declin|denied|cancel/i.test(text)) return 'The wallet didn’t sign, so nothing was sent.';
  if (/insufficient|underfunded|balance/i.test(text)) return 'This account doesn’t have enough to cover it.';
  return text.split('\n')[0].slice(0, 200);
}

export async function send<T>(tx: { signAndSend: () => Promise<{ result: T; sendTransactionResponse?: { hash: string } }> }) {
  const sent = await tx.signAndSend();
  return { result: sent.result, hash: sent.sendTransactionResponse?.hash };
}

export function unwrap<T>(r: { unwrap: () => T } | T): T {
  return typeof (r as { unwrap?: unknown }).unwrap === 'function' ? (r as { unwrap: () => T }).unwrap() : (r as T);
}
