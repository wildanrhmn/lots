// Runs two real draws on testnet and verifies them independently.
// Usage: npm run e2e:testnet   (needs the `lots-deployer` identity from scripts/deploy.sh)
import { execFileSync } from 'node:child_process';
import { Keypair } from '@stellar/stellar-sdk';
import { basicNodeSigner } from '@stellar/stellar-sdk/contract';
import { lots, roundFor, runDraw, timeOf, verifyDraw, TESTNET, type Signer } from '../src/index.ts';

const net = TESTNET;
const explorer = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function signer(kp: Keypair): Signer {
  const s = basicNodeSigner(kp, net.passphrase);
  return { publicKey: kp.publicKey(), signTransaction: (xdr) => s.signTransaction(xdr) as Promise<{ signedTxXdr: string }> };
}

async function send<T>(label: string, tx: { signAndSend: () => Promise<{ result: T; sendTransactionResponse?: { hash: string } }> }) {
  const sent = await tx.signAndSend();
  console.log(`${label}: ${explorer(sent.sendTransactionResponse!.hash)}`);
  return sent.result;
}

async function funded(): Promise<Keypair> {
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot ${res.status}`);
  return kp;
}

const creator = Keypair.fromSecret(execFileSync('stellar', ['keys', 'show', 'lots-deployer'], { encoding: 'utf8' }).trim());
const client = lots(net, signer(creator));
const closesAt = Math.floor(Date.now() / 1000) + 90;
const round = roundFor(closesAt);
console.log(`Entries close at ${new Date(closesAt * 1000).toISOString()}, decided by drand round ${round}`);

const namesId = await send('Create a names draw', await client.create({
  creator: creator.publicKey(), title: 'Testnet office raffle', kind: { tag: 'Names', values: undefined },
  winners: 3, closes_at: BigInt(closesAt), round: BigInt(round), prize: undefined,
}));
const names = Array.from({ length: 20 }, (_, i) => `Person ${i + 1}`);
await send('Add 20 names', await client.add_names({ id: namesId.unwrap(), names }));

const prizeId = await send('Create a wallets draw, 2 × 1 XLM escrowed', await client.create({
  creator: creator.publicKey(), title: 'Testnet giveaway', kind: { tag: 'Wallets', values: undefined },
  winners: 2, closes_at: BigInt(closesAt), round: BigInt(round), prize: { token: net.xlm, amount: 10_000_000n },
}));
const people = await Promise.all(Array.from({ length: 5 }, funded));
for (const [i, kp] of people.entries()) {
  await send(`Account ${i + 1} joins`, await lots(net, signer(kp)).join({ id: prizeId.unwrap(), entrant: kp.publicKey() }));
}

const wait = timeOf(round) * 1000 - Date.now() + 4_000;
console.log(`Waiting ${Math.ceil(wait / 1000)} s for round ${round}…`);
await sleep(Math.max(wait, 0));

for (const id of [namesId.unwrap(), prizeId.unwrap()]) {
  const draw = (await client.get({ id })).result.unwrap();
  const tx = id === namesId.unwrap() ? await runDraw(client, draw) : await client.draw({ id, signature: undefined });
  const winners = (await send(`Draw ${id}`, tx)).unwrap();
  const after = (await client.get({ id })).result.unwrap();
  const check = await verifyDraw(after, winners);
  const entrants = (await client.entrants({ id, start: 0, limit: 100 })).result.unwrap();
  console.log(`  winners: ${winners.map((w) => entrants[w].values[0]).join(', ')}`);
  console.log(`  independent check: signature ${check.signature}, randomness ${check.randomness}, winners ${check.winners}`);
  if (!check.signature || !check.randomness || !check.winners) process.exit(1);
}
console.log(`Payouts: ${(await client.unpaid({ id: prizeId.unwrap() })).result.length === 0 ? 'all winners paid at the draw' : 'some unpaid'}`);
