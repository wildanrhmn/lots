import { useEffect, useMemo, useState } from 'react';
import { pick, seed } from '@lots/sdk';
import { useBeacon } from '../../hooks/useBeacon';
import s from './Uses.module.css';
import { useSeen } from './useSeen';

// examples stay inside the contract's limits: 10,000 entrants, 100 winners, 25 paid winners
const USES = [
  { what: 'Giveaways that pay out', n: 500, k: 10, unit: 'wallets', note: '25 XLM each, paid as they’re picked' },
  { what: 'Savings circle order', n: 12, k: 12, unit: 'members', note: 'everyone drawn: the order is who collects when' },
  { what: 'Oversubscribed places', n: 3000, k: 100, unit: 'sign-ups', note: 'those picked get a place' },
  { what: 'Juries and reviewers', n: 40, k: 5, unit: 'reviewers', note: '5 on the panel' },
  { what: 'Audit samples', n: 2400, k: 50, unit: 'receipts', note: '50 get checked' },
  { what: 'Team picks', n: 6, k: 1, unit: 'people', note: '1 gives the demo' },
];

const STATS = [
  { v: '10,000', l: 'entrants in one draw' },
  { v: '100', l: 'winners in one draw' },
  { v: '25', l: 'winners paid in the draw itself' },
  { v: '30', l: 'days to claim a prize that couldn’t be sent' },
];

const hexBytes = (hex: string) => Uint8Array.from((hex.match(/../g) ?? []).map((b) => parseInt(b, 16)));

/** Lays n entrants out as a grid of dots, or a row of balls when there are few. */
function layout(n: number) {
  if (n <= 12) {
    const cols = n <= 6 ? n : 6;
    return { cols, rows: Math.ceil(n / cols), big: true };
  }
  const cols = Math.ceil(Math.sqrt(n * 2.6));
  return { cols, rows: Math.ceil(n / cols), big: false };
}

function Stage({ use, randomness, round }: { use: (typeof USES)[number]; randomness: string; round: number }) {
  const winners = useMemo(() => pick(seed(hexBytes(randomness), 0), use.n, use.k), [randomness, use]);
  const order = useMemo(() => new Map(winners.map((w, i) => [w, i])), [winners]);
  const { cols, rows, big } = layout(use.n);
  const W = 600;
  const step = W / cols;
  const H = rows * step;
  const r = big ? step * 0.36 : Math.max(step * 0.3, 1.1);

  return (
    <div className={s.stage}>
      <div className={s.stageHead}>
        <span className={s.big}>
          {use.k} <i>of</i> {use.n.toLocaleString('en-US')}
        </span>
        <span className={s.unit}>
          {use.unit} · {use.note}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className={s.field} key={`${use.what}-${round}`} aria-hidden="true">
        {Array.from({ length: use.n }, (_, i) => {
          const at = order.get(i);
          const x = (i % cols) * step + step / 2;
          const y = Math.floor(i / cols) * step + step / 2;
          return (
            <g key={i} className={at === undefined ? s.out : s.won} style={at === undefined ? undefined : { animationDelay: `${Math.min(at * (big ? 90 : 30), 1500)}ms` }}>
              <circle cx={x} cy={y} r={r} />
              {big && at !== undefined && (
                <text x={x} y={y} dy="0.35em" fontSize={r * 0.9}>
                  {use.k === use.n ? at + 1 : '✓'}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <p className={s.foot}>
        <span>
          Picked from drand round <b>{round.toLocaleString('en-US')}</b> with the selection code the contract runs
        </span>
        <span className={s.ids}>
          In draw order:{'  '}
          {winners
            .slice(0, 8)
            .map((w) => `#${w + 1}`)
            .join('  ')}
          {winners.length > 8 ? '  …' : ''}
        </span>
      </p>
    </div>
  );
}

export function Uses() {
  const live = useBeacon();
  const [ref, seen] = useSeen<HTMLDivElement>(0.2);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);

  // walk through the examples, two rounds each, until someone picks one
  useEffect(() => {
    if (held || !seen) return;
    const t = setInterval(() => setActive((a) => (a + 1) % USES.length), 6000);
    return () => clearInterval(t);
  }, [held, seen]);

  const choose = (i: number) => {
    setHeld(true);
    setActive(i);
  };

  return (
    <section className={s.uses} aria-labelledby="uses-title">
      <span className={s.chip}>Per draw</span>
      <h2 id="uses-title" className={s.hidden}>
        What fits in one draw
      </h2>
      <dl className={s.stats}>
        {STATS.map((x) => (
          <div key={x.l}>
            <dt>{x.v}</dt>
            <dd>{x.l}</dd>
          </div>
        ))}
      </dl>

      <div ref={ref} className={s.split}>
        <div>
          <span className={s.chip}>Draw it for</span>
          <ul className={s.list} onMouseLeave={() => setHeld(false)}>
            {USES.map((u, i) => (
              <li key={u.what}>
                <button
                  className={i === active ? s.on : ''}
                  aria-pressed={i === active}
                  onMouseEnter={() => choose(i)}
                  onFocus={() => choose(i)}
                  onClick={() => choose(i)}
                >
                  {u.what}
                  {i === active && !held && seen && <span className={s.timer} key={active} />}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {live ? (
          <Stage use={USES[active]} randomness={live.randomness} round={live.round} />
        ) : (
          <div className={`${s.stage} ${s.waiting}`}>Waiting for drand…</div>
        )}
      </div>
    </section>
  );
}
