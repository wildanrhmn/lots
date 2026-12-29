import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { timeOf } from '@lots/sdk';
import { useNow } from '../hooks/useNow';
import { NETWORK } from '../lib/config';
import { reader, unwrap, type Draw } from '../lib/lots';
import { span, when, xlm } from '../lib/format';
import s from './Draws.module.css';

const SHOW = 30;

type Stage = 'Open' | 'Waiting' | 'Ready' | 'Drawn' | 'Cancelled';
const FILTERS: { key: Stage | 'All'; label: string }[] = [
  { key: 'All', label: 'All' },
  { key: 'Open', label: 'Open' },
  { key: 'Waiting', label: 'Waiting for drand' },
  { key: 'Ready', label: 'Ready to draw' },
  { key: 'Drawn', label: 'Drawn' },
  { key: 'Cancelled', label: 'Cancelled' },
];

function stage(d: Draw, now: number): Stage {
  if (d.status.tag !== 'Open') return d.status.tag as Stage;
  if (now < Number(d.closes_at)) return 'Open';
  return now < timeOf(Number(d.round)) ? 'Waiting' : 'Ready';
}

function status(d: Draw, st: Stage, now: number): string {
  if (st === 'Open') return `closes in ${span(Number(d.closes_at) - now)}`;
  if (st === 'Waiting') return `round in ${span(timeOf(Number(d.round)) - now)}`;
  if (st === 'Ready') return 'ready to draw';
  if (st === 'Drawn') return `drawn ${when(Number(d.drawn_at))}`;
  return 'cancelled';
}

export function Draws() {
  const [draws, setDraws] = useState<Draw[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Stage | 'All'>('All');
  const now = useNow();

  const load = useCallback(async () => {
    try {
      const count = Number((await reader.count()).result);
      const ids = Array.from({ length: Math.min(SHOW, count) }, (_, i) => BigInt(count - i));
      setDraws(await Promise.all(ids.map(async (id) => unwrap((await reader.get({ id })).result))));
      setTotal(count);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const staged = (draws ?? []).map((d) => ({ d, st: stage(d, now) }));
  const counts = staged.reduce<Record<string, number>>((m, { st }) => ({ ...m, [st]: (m[st] ?? 0) + 1 }), {});
  // a draw can move on while you look; don't leave an empty filter behind
  const active = filter === 'All' || counts[filter] ? filter : 'All';
  const shown = staged.filter(({ st }) => active === 'All' || st === active);

  return (
    <main className={s.page}>
      <header className={s.head}>
        <span className={s.chip}>Draws</span>
        <h1 className={s.h1}>
          Every draw,
          <br />
          in public.
        </h1>
        <p className={s.sub}>
          Everything the Lots contract on Stellar testnet holds, newest first. Open any draw to check its result yourself.
        </p>
        {draws && (
          <dl className={s.stats}>
            <div>
              <dt>{total.toLocaleString('en-US')}</dt>
              <dd>draws made</dd>
            </div>
            <div>
              <dt>{(counts.Open ?? 0) + (counts.Waiting ?? 0)}</dt>
              <dd>open or waiting for drand</dd>
            </div>
            <div>
              <dt>{counts.Ready ?? 0}</dt>
              <dd>ready for anyone to run</dd>
            </div>
            <div>
              <dt>{counts.Drawn ?? 0}</dt>
              <dd>drawn and checkable</dd>
            </div>
          </dl>
        )}
      </header>

      {draws && draws.length > 0 && (
        <div className={s.filters} role="group" aria-label="Filter draws">
          {FILTERS.filter((f) => f.key === 'All' || counts[f.key]).map((f) => (
            <button key={f.key} aria-pressed={active === f.key} onClick={() => setFilter(f.key)}>
              {f.label} <em>{f.key === 'All' ? staged.length : counts[f.key]}</em>
            </button>
          ))}
        </div>
      )}

      {error && !draws && (
        <p className={s.message}>
          Couldn’t read the contract: {error}{' '}
          <button className={s.retry} onClick={load}>
            Try again
          </button>
        </p>
      )}
      {!draws && !error && (
        <p className={s.message}>
          <i className={s.spin} aria-hidden="true" /> Reading the contract…
        </p>
      )}
      {draws?.length === 0 && (
        <div className={s.empty}>
          <p>No draws yet.</p>
          <Link to="/new" className={s.go}>
            Start the first one
          </Link>
        </div>
      )}

      <ul className={s.list}>
        {shown.map(({ d, st }, i) => {
          const prize = d.prize_token ? d.prize_amount : 0n;
          return (
            <li key={d.id.toString()} style={{ animationDelay: `${Math.min(i, 10) * 50}ms` }}>
              <Link to={`/d/${d.id}`} className={s.row} data-s={st}>
                <span className={s.id}>#{d.id.toString()}</span>
                <span className={s.title}>{d.title}</span>
                <span className={s.meta}>
                  {d.entrants.toLocaleString('en-US')} {d.kind.tag === 'Names' ? 'name' : 'wallet'}
                  {d.entrants === 1 ? '' : 's'} · {d.winners} winner{d.winners === 1 ? '' : 's'}
                  {prize > 0n ? ` · ${xlm(prize)} ${d.prize_token === NETWORK.xlm ? 'XLM' : 'tokens'} each` : ''} · round{' '}
                  {Number(d.round).toLocaleString('en-US')}
                </span>
                <span className={s.state}>
                  <i aria-hidden="true" />
                  {status(d, st, now)}
                </span>
                <svg className={s.arrow} viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h12M11 5l5 5-5 5" />
                </svg>
              </Link>
            </li>
          );
        })}
      </ul>
      {total > SHOW && <p className={s.message}>Showing the newest {SHOW} of {total.toLocaleString('en-US')}.</p>}
    </main>
  );
}
