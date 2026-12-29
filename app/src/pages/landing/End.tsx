import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import { roundFor, timeOf } from '@lots/sdk';
import { Wordmark } from '../../ui/Wordmark';
import s from './End.module.css';

// the new-draw form opens with entries closing in 3 minutes
const DEFAULT_CLOSE = 180;

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function End() {
  const now = useNow();
  const round = roundFor(now + DEFAULT_CLOSE);
  const left = timeOf(round) - now;
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');

  return (
    <>
      <section className={s.end} aria-labelledby="end-title">
        <span className={s.ball} aria-hidden="true" key={round} />
        <h2 id="end-title" className={s.h2}>
          Your next draw,
          <br />
          settled in public.
        </h2>
        <p className={s.live}>
          Start one now with entries closing in 3 minutes, and it will be decided by drand round{' '}
          <b>
            <span className={s.hidden}>{round.toLocaleString('en-US')}</span>
            <NumberFlow value={round} format={{ useGrouping: true }} trend={1} aria-hidden="true" />
          </b>
          , which lands in{' '}
          <b className={s.clock}>
            {mm}:{ss}
          </b>
          . Nobody knows that number yet.
        </p>
        <Link to="/new" className={s.cta}>
          Start a draw
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 10h12M11 5l5 5-5 5" />
          </svg>
        </Link>
      </section>

      <footer className={s.foot}>
        <nav className={s.links} aria-label="Footer">
          <Link to="/new">Start a draw</Link>
          <Link to="/draws">Draws</Link>
          <Link to="/developers">Developers</Link>
          <a href="https://drand.love" target="_blank" rel="noreferrer">
            drand ↗
          </a>
          <a href="https://github.com/wildanrhmn/lots" target="_blank" rel="noreferrer">
            Source ↗
          </a>
          <a href="#top" className={s.top}>
            Back to top ↑
          </a>
        </nav>
        <p className={s.note}>Running on Stellar testnet. Randomness from drand’s quicknet, checked on-chain.</p>
        <a href="#top" className={s.mark} aria-label="Lots, back to top">
          <Wordmark ball="var(--yellow)" core="var(--coal)" />
        </a>
      </footer>
    </>
  );
}
