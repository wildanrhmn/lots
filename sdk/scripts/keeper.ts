// Runs every draw whose entries have closed and whose drand round is out.
// Anyone can run it; the contract doesn't care who calls `draw`.
// Usage: npm run keeper [-- --once]   (signs with the `lots-deployer` identity, or LOTS_KEEPER_SECRET)
import { execFileSync } from 'node:child_process';
import { Keypair } from '@stellar/stellar-sdk';
import { basicNodeSigner } from '@stellar/stellar-sdk/contract';
import { lots, runDraw, timeOf, TESTNET } from '../src/index.ts';

const net = TESTNET;
const once = process.argv.includes('--once');
const secret = process.env.LOTS_KEEPER_SECRET ?? execFileSync('stellar', ['keys', 'show', 'lots-deployer'], { encoding: 'utf8' }).trim();
const kp = Keypair.fromSecret(secret);
const s = basicNodeSigner(kp, net.passphrase);
const client = lots(net, { publicKey: kp.publicKey(), signTransaction: (x) => s.signTransaction(x) as Promise<{ signedTxXdr: string }> });

// Draws below this id are settled for good; start scanning from here next time.
let from = 1;

async function sweep(): Promise<void> {
  const count = Number((await client.count()).result);
  const now = Date.now() / 1000;
  for (let id = from; id <= count; id++) {
    const draw = (await client.get({ id: BigInt(id) })).result.unwrap();
    const open = draw.status.tag === 'Open';
    if (!open && id === from) from++;
    if (!open || Number(draw.closes_at) > now || timeOf(Number(draw.round)) > now) continue;
    try {
      const sent = await (await runDraw(client, draw)).signAndSend();
      console.log(`draw ${id}: ${sent.result.unwrap().length} winner(s), tx ${sent.sendTransactionResponse?.hash}`);
    } catch (e) {
      console.error(`draw ${id}: ${e instanceof Error ? e.message.split('\n')[0] : e}`);
    }
  }
}

do {
  await sweep();
  if (!once) await new Promise((r) => setTimeout(r, 15_000));
} while (!once);
