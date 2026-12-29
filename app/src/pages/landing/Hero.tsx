import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import { roundAt } from '@lots/sdk';
import { useBeacon } from '../../hooks/useBeacon';
import { Wordmark } from '../../ui/Wordmark';
import s from './Hero.module.css';

/** Wall clock in ms, ticking on each second boundary. */
function useSecond() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      t = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    t = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    return () => clearTimeout(t);
  }, []);
  return now;
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** 35212345 -> [35, 21, 23, 45]; extra leading digits stay in the first corner. */
function corners(round: number): number[] {
  const d = String(round).padStart(8, '0');
  const head = d.slice(0, d.length - 6);
  return [Number(head), Number(d.slice(-6, -4)), Number(d.slice(-4, -2)), Number(d.slice(-2))];
}

export function Hero() {
  const now = useSecond();
  const live = useBeacon();
  const [ref, { w, h }] = useSize<HTMLElement>();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // quicknet rounds land on unix seconds divisible by 3, so the round and the
  // second hand move together.
  const round = roundAt(now / 1000);
  const [a, b, c, d] = corners(round);

  const t = new Date(now);
  // count 3-second steps from page load so the angle stays small; 20 steps a minute
  const [first] = useState(() => Math.floor(Date.now() / 3000));
  const sec = ((first % 20) + Math.floor(now / 3000) - first) * 18;
  const min = (t.getMinutes() + t.getSeconds() / 60) * 6;
  const hour = ((t.getHours() % 12) + t.getMinutes() / 60) * 30;

  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(h * 0.4, w * 0.46);
  const core = R * 0.58;
  const pitch = Math.max(w / 9.6, 56);
  const dots: { x: number; y: number; lit: number }[] = [];
  if (w) {
    for (let x = cx - Math.ceil(cx / pitch) * pitch; x < w + 1; x += pitch)
      for (let y = cy - Math.ceil(cy / pitch) * pitch; y < h + 1; y += pitch) {
        const dist = Math.hypot(x - cx, y - cy);
        dots.push({ x, y, lit: Math.min(Math.max((R * 0.82 - dist) / (R * 0.3), 0), 1) });
      }
  }

  const hand = (angle: number, len: number, cls: string, animate = false) => (
    <g
      className={`${cls} ${animate && ready ? s.step : ''}`}
      style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}
    >
      <line x1={cx} y1={cy} x2={cx} y2={cy - len} />
      <circle cx={cx} cy={cy - len} r={5} />
    </g>
  );

  return (
    <section ref={ref} className={s.hero} aria-label="Lots">
      <svg className={s.field} width={w} height={h} aria-hidden="true">
        {dots.map((p) => (
          <circle key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r={3} className={s.dot} />
        ))}
      </svg>

      <div key={round} className={s.ball} style={{ width: R * 2, height: R * 2 }} aria-hidden="true" />

      <svg className={s.field} width={w} height={h} aria-hidden="true">
        {dots.map((p) =>
          p.lit > 0 ? <circle key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r={3} className={s.lit} opacity={p.lit} /> : null,
        )}
        {w > 0 && (
          <g className={s.hands}>
            {hand(hour, core * 0.78, s.hour)}
            {hand(min, core * 1.08, s.min)}
            {hand(sec, core * 1.4, s.sec, true)}
            <circle cx={cx} cy={cy} r={4} className={s.pin} />
          </g>
        )}
      </svg>

      <h1 className={s.digits} aria-label={`drand round ${round.toLocaleString('en-US')}`}>
        {[a, b, c, d].map((n, i) => (
          <span key={i} className={s[`c${i}`]} aria-hidden="true">
            <NumberFlow value={n} format={{ minimumIntegerDigits: 2, useGrouping: false }} trend={1} />
          </span>
        ))}
      </h1>

      <Link to="/" className={s.brand}>
        <Wordmark ball="var(--coal)" core="var(--yellow)" />
      </Link>

      <button className={s.ask} aria-expanded={open} aria-controls="what-round" onClick={() => setOpen((o) => !o)}>
        {open ? '×' : '?'}
      </button>
      {open && (
        <div id="what-round" className={s.note} role="dialog" aria-label="What these numbers are">
          <p className={s.noteHead}>
            The four corners are one number: drand round <b>{round.toLocaleString('en-US')}</b>.
          </p>
          <p>
            Every 3 seconds the League of Entropy signs a new random number. A Lots draw names a future round before entries
            close, so nobody knows the number that picks its winners, us included.
          </p>
          {live && (
            <p className={s.check}>
              <i className={live.verified ? s.ok : s.bad} />
              Round {live.round.toLocaleString('en-US')} {live.verified ? 'checked in your browser' : 'failed the check'} ·{' '}
              {live.verifyMs.toFixed(0)} ms
            </p>
          )}
        </div>
      )}

      <nav className={s.side} aria-label="Start">
        <Link to="/new" className={s.tile}>
          <span className={s.tip}>Start a draw</span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 4v12M4 10h12" />
          </svg>
        </Link>
        <Link to="/draws" className={`${s.tile} ${s.round}`}>
          <span className={s.tip}>Draws</span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="5" cy="10" r="1.6" />
            <circle cx="10" cy="10" r="1.6" />
            <circle cx="15" cy="10" r="1.6" />
          </svg>
        </Link>
      </nav>

      <a href="#lots" className={s.down}>
        <span>drand round {round.toLocaleString('en-US')}</span>
        <svg viewBox="0 0 12 20" aria-hidden="true">
          <path d="M6 1v17M1 13l5 5 5-5" />
        </svg>
      </a>
    </section>
  );
}
