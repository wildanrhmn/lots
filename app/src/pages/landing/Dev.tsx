import { useState } from 'react';
import { Link } from 'react-router-dom';
import { QUICKNET } from '@lots/sdk';
import { useBeacon } from '../../hooks/useBeacon';
import { EXPLORER, NETWORK } from '../../lib/config';
import s from './Dev.module.css';

const bytes = (hex: string) => (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));

/** One drand value drawn as a waveform of its bytes, played across the 3 s round. */
function Track({ label, sub, hex, url, tone, ok }: { label: string; sub: string; hex: string; url: string; tone: 'dark' | 'lit'; ok: boolean }) {
  const [copied, setCopied] = useState(false);
  const [delay] = useState(() => `-${Date.now() % 3000}ms`);
  const copy = async () => {
    await navigator.clipboard.writeText(hex);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <div className={`${s.track} ${s[tone]}`}>
      <div className={s.name}>
        <b>{label}</b>
        <span>{sub}</span>
      </div>
      <div className={s.wave} aria-hidden="true">
        <div className={s.bars}>
          {bytes(hex).map((v, i) => (
            <i key={i} style={{ height: `${18 + (v / 255) * 82}%` }} />
          ))}
        </div>
        <div className={`${s.bars} ${s.played}`} style={{ animationDelay: delay }}>
          {bytes(hex).map((v, i) => (
            <i key={i} style={{ height: `${18 + (v / 255) * 82}%` }} />
          ))}
        </div>
        <span className={s.head} style={{ animationDelay: delay }} />
      </div>
      <div className={s.ctrl}>
        <span className={s.state} title={ok ? 'Signature checked in your browser' : 'Signature failed the check'}>
          {ok ? '✓' : '!'}
        </span>
        <button onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
          {copied ? (
            <svg viewBox="0 0 20 20"><path d="M4 10.5l4 4 8-9" /></svg>
          ) : (
            <svg viewBox="0 0 20 20"><rect x="7" y="7" width="9" height="9" rx="2" /><path d="M13 4H6a2 2 0 0 0-2 2v7" /></svg>
          )}
        </button>
        <a href={url} target="_blank" rel="noreferrer" aria-label={`Open round on drand`}>
          <svg viewBox="0 0 20 20"><path d="M7 13l7-7M8 6h6v6" /></svg>
        </a>
      </div>
    </div>
  );
}

const RUST = [
  ['// commit to a round that hasn’t happened yet', 'c'],
  ['let round = beacon.round_at(&(now + 60)) + 1;', 'k'],
  ['', ''],
  ['// later, anyone hands in drand’s signature', 'c'],
  ['let r: BytesN<32> = beacon.publish(&round, &signature);', 'k'],
] as const;

export function Dev() {
  const live = useBeacon();
  const url = live ? `https://api.drand.sh/${QUICKNET.hash}/public/${live.round}` : '';
  return (
    <section className={s.dev} aria-labelledby="dev-title">
      <span className={s.chip}>For developers</span>
      <h2 id="dev-title" className={s.h2}>
        Randomness any
        <br />
        contract can check.
      </h2>

      <div className={s.tracks} aria-live="off">
        {live ? (
          <>
            <Track
              label={`Round ${live.round.toLocaleString('en-US')}`}
              sub="drand’s signature · 48 bytes"
              hex={live.signature}
              url={url}
              tone="dark"
              ok={live.verified}
            />
            <Track label="Randomness" sub="sha256 of the signature · 32 bytes" hex={live.randomness} url={url} tone="lit" ok={live.verified} />
          </>
        ) : (
          <p className={s.wait}>Waiting for drand…</p>
        )}
      </div>

      <div className={s.panel}>
        <div className={s.copy}>
          <h3>One call from your contract</h3>
          <p>
            The Lots beacon is a public Soroban contract. Commit to a future round while your outcome is still open, then
            take its randomness once drand signs it.
          </p>
          <ul>
            <li>27.5M instructions to check a signature, under 7% of a transaction’s limit</li>
            <li>No admin and no upgrade path; drand’s key is fixed at deploy</li>
            <li>
              Beacon on testnet{' '}
              <a href={`${EXPLORER}/contract/${NETWORK.beacon}`} target="_blank" rel="noreferrer">
                {NETWORK.beacon.slice(0, 6)}…{NETWORK.beacon.slice(-4)}
              </a>
            </li>
          </ul>
          <Link to="/developers" className={s.more}>
            Read the developer notes
          </Link>
        </div>
        <pre className={s.code} aria-label="Rust example">
          {RUST.map(([line, kind], i) => (
            <span key={i} className={kind === 'k' ? s.key : kind === 'c' ? s.note : ''}>
              {line || ' '}
            </span>
          ))}
        </pre>
      </div>
    </section>
  );
}
