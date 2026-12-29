import { useEffect, useState } from 'react';
import { DST, QUICKNET, verifyDraw, type Check } from '@lots/sdk';
import type { Draw } from '../lib/lots';
import s from '../pages/DrawPage.module.css';

/** Re-checks a finished draw in this browser, from drand's own data. */
export function Verify({ draw, winners }: { draw: Draw; winners: number[] }) {
  const [check, setCheck] = useState<Check | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState(0);

  useEffect(() => {
    let live = true;
    setCheck(null);
    verifyDraw(draw, winners)
      .then((c) => live && setCheck(c))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [draw, winners, runs]);

  const url = `https://api.drand.sh/${QUICKNET.hash}/public/${draw.round}`;
  const rows: [keyof Pick<Check, 'signature' | 'randomness' | 'winners'>, string, string][] = [
    ['signature', 'drand signed this round', `BLS signature checked against the League of Entropy’s public key, here in your browser.`],
    ['randomness', 'The contract used that round', 'The randomness stored on Stellar equals sha256 of drand’s signature.'],
    ['winners', 'The winners follow from it', `Re-running the selection with seed sha256(randomness ‖ draw ${draw.id}) gives the same positions.`],
  ];

  return (
    <section className={s.verify}>
      <div className={s.verifyHead}>
        <h2>Check it yourself</h2>
        <button className={s.link} onClick={() => setRuns((n) => n + 1)}>
          Run again
        </button>
      </div>
      {error && <p className={s.error}>Couldn’t reach drand: {error}</p>}
      <ul className={s.checks}>
        {rows.map(([key, title, body]) => (
          <li key={key}>
            <span className={`${s.stamp} ${check ? (check[key] ? s.ok : s.bad) : s.wait}`}>{check ? (check[key] ? '✓' : '✕') : '…'}</span>
            <div>
              <b>{title}</b>
              <span>{body}</span>
            </div>
          </li>
        ))}
      </ul>
      {check && (
        <dl className={s.raw}>
          <dt>Round</dt>
          <dd>
            <a href={url} target="_blank" rel="noreferrer">
              {check.round.round}
            </a>
          </dd>
          <dt>Signature</dt>
          <dd>{check.round.signature}</dd>
          <dt>Randomness</dt>
          <dd>{check.round.randomness}</dd>
          <dt>Hash-to-curve tag</dt>
          <dd>{DST}</dd>
          <dt>Positions</dt>
          <dd>{check.expected.join(', ') || 'none'}</dd>
        </dl>
      )}
    </section>
  );
}
