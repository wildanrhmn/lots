import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { timeOf } from '@lots/sdk';
import { reader, unwrap, type Draw } from '../lib/lots';
import { when } from '../lib/format';
import s from './Draws.module.css';

const SHOW = 30;

function stage(d: Draw, now: number): string {
  if (d.status.tag !== 'Open') return d.status.tag;
  if (now < Number(d.closes_at)) return 'Open';
  return now < timeOf(Number(d.round)) ? 'Waiting for drand' : 'Ready to draw';
}

export function Draws() {
  const [draws, setDraws] = useState<Draw[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const count = Number((await reader.count()).result);
      const ids = Array.from({ length: Math.min(SHOW, count) }, (_, i) => BigInt(count - i));
      setDraws(await Promise.all(ids.map(async (id) => unwrap((await reader.get({ id })).result))));
    })().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const now = Date.now() / 1000;
  return (
    <main className={s.page}>
      <h1 className={s.h1}>Draws</h1>
      <p className={s.sub}>Every draw on the Lots testnet contract, newest first. Each one can be checked by anyone.</p>
      {error && <p className={s.empty}>{error}</p>}
      {!draws && !error && <p className={s.empty}>Reading the contract…</p>}
      {draws?.length === 0 && <p className={s.empty}>No draws yet.</p>}
      <ul className={s.list}>
        {draws?.map((d) => {
          const st = stage(d, now);
          return (
            <li key={d.id.toString()}>
              <Link to={`/d/${d.id}`}>
                <span className={s.id}>#{d.id.toString()}</span>
                <span className={s.title}>{d.title}</span>
                <span className={`${s.cell} ${s.hide}`}>
                  {d.entrants.toLocaleString()} {d.kind.tag === 'Names' ? 'name' : 'wallet'}{d.entrants === 1 ? '' : 's'}
                </span>
                <span className={`${s.cell} ${s.hide}`}>
                  {d.winners} winner{d.winners === 1 ? '' : 's'}
                </span>
                <span className={s.state} data-s={d.status.tag}>
                  {st === 'Drawn' ? `Drawn ${when(Number(d.drawn_at))}` : st}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
