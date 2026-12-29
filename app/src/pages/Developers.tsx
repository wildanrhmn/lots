import { useEffect, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { BeaconContract, QUICKNET, roundAt } from '@lots/sdk';
import { useNow } from '../hooks/useNow';
import { EXPLORER, NETWORK } from '../lib/config';
import s from './Developers.module.css';

const beacon = new BeaconContract.Client({ contractId: NETWORK.beacon, rpcUrl: NETWORK.rpcUrl, networkPassphrase: NETWORK.passphrase });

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

const round = await fetchRound(35247366);         // checked against drand's key
const sig = uncompressed(round.signature);         // the 96-byte form the beacon takes

const client = lots(TESTNET);
const draw = (await client.get({ id: 9n })).result.unwrap();
const winners = (await client.winners({ id: 9n })).result;
const check = await verifyDraw(draw, [...winners]); // { signature, randomness, winners }`;

const API: [string, string, string][] = [
  ['publish', '(round: u64, signature: BytesN<96>) → BytesN<32>', 'Checks drand’s signature for the round, stores its randomness and returns it. Publishing a stored round again just returns it.'],
  ['verify', '(round: u64, signature: BytesN<96>) → BytesN<32>', 'The same check, without storing anything.'],
  ['randomness', '(round: u64) → Option<BytesN<32>>', 'A round’s randomness, if someone has published it here.'],
  ['latest', '() → u64', 'The highest round published here, or 0.'],
  ['round_at', '(timestamp: u64) → u64', 'The last round drand had published at that time.'],
  ['time_of', '(round: u64) → u64', 'When drand publishes that round.'],
  ['chain', '() → Chain', 'drand’s public key, genesis time and period, fixed at deploy.'],
];

const TRUST: [string, string][] = [
  [
    'drand',
    'Each round is a threshold BLS signature from the League of Entropy, a group of independent organizations. A round only exists once enough of them sign, so no single member, and nobody outside, can know it early.',
  ],
  [
    'Stellar',
    'The contract checks the signature against drand’s public key, so a relayer can’t hand in a fake round. Ledger time decides when entries close, and a round is only accepted if it lands at least 60 seconds after that.',
  ],
  ['Lots', 'Nothing. There is no admin key, no server and no operator. If drand stops, draws wait until it publishes.'],
];

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className={s.copy}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      aria-label={`Copy ${label}`}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

function Code({ code, label }: { code: string; label: string }) {
  return (
    <pre className={s.code} aria-label={label}>
      <Copy text={code} label={label} />
      <code>
        {code.split('\n').map((line, i) => {
          const at = line.indexOf('//');
          return (
            <span key={i}>
              {at < 0 ? line : line.slice(0, at)}
              {at >= 0 && <i>{line.slice(at)}</i>}
              {'\n'}
            </span>
          );
        })}
      </code>
    </pre>
  );
}

export function Developers() {
  const now = useNow();
  const [stored, setStored] = useState<number | null>(null);
  const [lang, setLang] = useState<'rust' | 'ts'>('rust');

  useEffect(() => {
    const read = () =>
      beacon
        .latest()
        .then((t) => setStored(Number(t.result)))
        .catch(() => {});
    read();
    const t = setInterval(read, 15000);
    return () => clearInterval(t);
  }, []);

  const contracts: [string, string, string][] = [
    ['Beacon', NETWORK.beacon, 'Checks drand rounds and keeps them. Any contract can call it.'],
    ['Lots', NETWORK.lots, 'Draws: entries, prizes and winners, using the beacon.'],
  ];

  return (
    <main className={s.page}>
      <header className={s.head}>
        <span className={s.chip}>For developers</span>
        <h1 className={s.h1}>
          Randomness
          <br />
          for your contract.
        </h1>
        <p className={s.lede}>
          The Lots beacon is a public Soroban contract that checks drand rounds on-chain. Use it for anything nobody should be
          able to steer: lotteries and raffles, fair ordering, random audits, games, jury and reviewer selection.
        </p>
      </header>

      <dl className={s.live}>
        <div>
          <dt>drand is at round</dt>
          <dd>
            <NumberFlow value={roundAt(now)} format={{ useGrouping: true }} trend={1} />
          </dd>
          <span>quicknet, a new round every {QUICKNET.period} s</span>
        </div>
        <div>
          <dt>Latest round stored on the beacon</dt>
          <dd>{stored === null ? '…' : stored.toLocaleString('en-US')}</dd>
          <span>the highest round anyone has published here</span>
        </div>
        <div>
          <dt>Checking one signature</dt>
          <dd>27.5M</dd>
          <span>instructions, under 7% of a transaction’s limit</span>
        </div>
      </dl>

      <section className={s.section} aria-labelledby="use-title">
        <div className={s.side}>
          <h2 id="use-title">One call from your contract</h2>
          <p>
            Commit to a round while your outcome is still open. Once drand signs it, anyone hands in the signature and your
            contract gets 32 bytes nobody could have known.
          </p>
          <p className={s.small}>
            The SDK lives in{' '}
            <a href="https://github.com/wildanrhmn/lots/tree/main/sdk" target="_blank" rel="noreferrer">
              sdk/ of the Lots source ↗
            </a>
            : drand fetching, BLS checks in the browser and contract clients.
          </p>
        </div>
        <div className={s.block}>
          <div className={s.tabs} role="tablist" aria-label="Language">
            <button role="tab" aria-selected={lang === 'rust'} onClick={() => setLang('rust')}>
              Soroban · Rust
            </button>
            <button role="tab" aria-selected={lang === 'ts'} onClick={() => setLang('ts')}>
              TypeScript
            </button>
          </div>
          {lang === 'rust' ? <Code code={RUST} label="Rust example" /> : <Code code={TS} label="TypeScript example" />}
        </div>
      </section>

      <section className={s.section} aria-labelledby="api-title">
        <div className={s.side}>
          <h2 id="api-title">The beacon’s functions</h2>
          <p>
            Errors: <code>BadSignature</code> (1), <code>RoundZero</code> (2), <code>BadChain</code> (3).
          </p>
        </div>
        <ul className={s.api}>
          {API.map(([name, sig, what]) => (
            <li key={name}>
              <code>
                <b>{name}</b>
                {sig}
              </code>
              <span>{what}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.section} aria-labelledby="ids-title">
        <div className={s.side}>
          <h2 id="ids-title">Contracts on testnet</h2>
          <p>Neither has an admin or an upgrade path. drand’s chain is fixed when the beacon is deployed.</p>
        </div>
        <div className={s.ids}>
          {contracts.map(([name, id, what], i) => (
            <div key={name} className={i === 0 ? s.lit : ''}>
              <b>{name}</b>
              <span>{what}</span>
              <code>{id}</code>
              <div className={s.row}>
                <Copy text={id} label={`${name} contract ID`} />
                <a href={`${EXPLORER}/contract/${id}`} target="_blank" rel="noreferrer">
                  Explorer ↗
                </a>
              </div>
            </div>
          ))}
          <div className={s.chainId}>
            <b>drand chain</b>
            <code>{QUICKNET.hash}</code>
          </div>
        </div>
      </section>

      <section className={s.section} aria-labelledby="trust-title">
        <div className={s.side}>
          <h2 id="trust-title">What you are trusting</h2>
        </div>
        <dl className={s.trust}>
          {TRUST.map(([who, what]) => (
            <div key={who}>
              <dt>{who}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={s.section} aria-labelledby="keeper-title">
        <div className={s.side}>
          <h2 id="keeper-title">Run the keeper</h2>
          <p>
            Draws don’t need their creator to come back. The keeper runs every draw whose round is out. Anyone can run one, and it
            signs with any funded testnet account.
          </p>
        </div>
        <Code code={`cd sdk\nnpm run keeper            # keeps watching, every 15 s\nnpm run keeper -- --once  # one pass, then exits`} label="Keeper commands" />
      </section>
    </main>
  );
}
