import { QUICKNET } from '@lots/sdk';
import { EXPLORER, NETWORK } from '../lib/config';
import s from './Developers.module.css';

const RUST = `#[contractclient(name = "BeaconClient")]
pub trait Beacon {
    fn publish(env: Env, round: u64, signature: BytesN<96>) -> BytesN<32>;
    fn round_at(env: Env, timestamp: u64) -> u64;
}

// When your inputs are final, commit to a round that hasn't happened yet.
let round = beacon.round_at(&(env.ledger().timestamp() + 60)) + 1;

// Later, anyone hands in drand's signature for that round. The beacon
// checks it against drand's public key and returns the randomness.
let randomness: BytesN<32> = beacon.publish(&round, &signature);`;

const TS = `import { fetchRound, uncompressed, verifyDraw, lots, TESTNET } from '@lots/sdk';

const round = await fetchRound(35247366);        // checked against drand's key
const sig = uncompressed(round.signature);        // the 96-byte form the beacon takes

const client = lots(TESTNET);
const draw = (await client.get({ id: 2n })).result.unwrap();
const winners = (await client.winners({ id: 2n })).result;
const check = await verifyDraw(draw, [...winners]); // { signature, randomness, winners }`;

export function Developers() {
  return (
    <main className={s.page}>
      <h1 className={s.h1}>Randomness for your contract</h1>
      <p className={s.lede}>
        The Lots beacon is a public Soroban contract that checks drand rounds on-chain. Any contract can use it for an outcome
        nobody can steer: lotteries and raffles, fair ordering, random audits, games, jury and reviewer selection.
      </p>

      <h2>Contracts on testnet</h2>
      <dl className={s.ids}>
        <dt>Beacon</dt>
        <dd>
          <a href={`${EXPLORER}/contract/${NETWORK.beacon}`} target="_blank" rel="noreferrer">
            {NETWORK.beacon}
          </a>
        </dd>
        <dt>Lots</dt>
        <dd>
          <a href={`${EXPLORER}/contract/${NETWORK.lots}`} target="_blank" rel="noreferrer">
            {NETWORK.lots}
          </a>
        </dd>
        <dt>drand chain</dt>
        <dd>
          quicknet {QUICKNET.hash.slice(0, 16)}…, a round every {QUICKNET.period} s
        </dd>
      </dl>
      <p>Neither contract has an admin or an upgrade path. The drand chain is fixed when the beacon is deployed.</p>

      <h2>From a Soroban contract</h2>
      <pre className={s.pre}>
        <code>{RUST}</code>
      </pre>
      <p>
        <code>publish</code> stores each round once, so the next caller can read it with <code>randomness(round)</code>. Checking a
        signature costs about 27.5 million CPU instructions, under 7% of a transaction’s limit.
      </p>

      <h2>From TypeScript</h2>
      <pre className={s.pre}>
        <code>{TS}</code>
      </pre>

      <h2>What you are trusting</h2>
      <table className={s.table}>
        <tbody>
          <tr>
            <th>drand</th>
            <td>
              Each round is a threshold BLS signature from the League of Entropy, a group of independent organizations. A round
              only exists once enough of them sign, so no single member, and nobody outside, can know it early.
            </td>
          </tr>
          <tr>
            <th>Stellar</th>
            <td>
              The contract checks the signature against drand’s public key, so a relayer can’t hand in a fake round. Ledger time
              decides when entries close; a round is only accepted if it lands at least 60 seconds after that.
            </td>
          </tr>
          <tr>
            <th>Lots</th>
            <td>Nothing. There is no admin key, no server and no operator. If drand stops, draws wait until it publishes.</td>
          </tr>
        </tbody>
      </table>

      <h2>Run the keeper</h2>
      <p>
        Draws don’t need their creator to come back. <code>npm run keeper</code> in <code>sdk/</code> runs every draw whose round
        is out; anyone can run one, and it signs with any funded testnet account.
      </p>
    </main>
  );
}
