import { Keypair, contract } from '@stellar/stellar-sdk';
import { StellarWalletsKit } from '@creit.tech/stellar-wallets-kit/sdk';
import { defaultModules } from '@creit.tech/stellar-wallets-kit/modules/utils';
import { Networks } from '@creit.tech/stellar-wallets-kit/types';
import { FRIENDBOT_URL, NETWORK } from './config';

export interface Wallet {
  kind: 'demo' | 'extension';
  address: string;
  signTransaction: contract.SignTransaction;
}

const DEMO_KEY = 'lots:demo-secret';

/** Testnet-only throwaway key kept in localStorage, so anyone can try Lots without a wallet. */
export function loadDemo(): Wallet | null {
  const secret = localStorage.getItem(DEMO_KEY);
  return secret ? demoFrom(Keypair.fromSecret(secret)) : null;
}

export async function createDemo(): Promise<Wallet> {
  const kp = Keypair.random();
  await fundWithFriendbot(kp.publicKey());
  localStorage.setItem(DEMO_KEY, kp.secret());
  return demoFrom(kp);
}

export function forgetDemo() {
  localStorage.removeItem(DEMO_KEY);
}

function demoFrom(kp: Keypair): Wallet {
  const { signTransaction } = contract.basicNodeSigner(kp, NETWORK.passphrase);
  return { kind: 'demo', address: kp.publicKey(), signTransaction };
}

let kitReady = false;

export async function connectExtension(): Promise<Wallet> {
  if (!kitReady) {
    StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
    kitReady = true;
  }
  const { address } = await StellarWalletsKit.authModal();
  const signTransaction: contract.SignTransaction = async (xdr, opts) => {
    const res = await StellarWalletsKit.signTransaction(xdr, {
      networkPassphrase: opts?.networkPassphrase ?? NETWORK.passphrase,
      address,
    });
    return { signedTxXdr: res.signedTxXdr, signerAddress: res.signerAddress };
  };
  return { kind: 'extension', address, signTransaction };
}

export async function fundWithFriendbot(address: string) {
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`);
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  if (String(body.detail ?? '').includes('already funded')) return;
  throw new Error(`Friendbot failed: ${body.detail ?? res.status}`);
}
