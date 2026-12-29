import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { runDraw, timeOf } from '@lots/sdk';
import { WalletChip } from '../components/Connect';
import { Verify } from '../components/Verify';
import { useDraw } from '../hooks/useDraw';
import { useNow } from '../hooks/useNow';
import { useWallet } from '../hooks/useWallet';
import { EXPLORER, NETWORK } from '../lib/config';
import { clock, short, span, when, xlm } from '../lib/format';
import { explain, send, writer, type Entrant } from '../lib/lots';
import s from './DrawPage.module.css';

const PLACES = ['1st', '2nd', '3rd'];
const CLAIM_WINDOW = 30 * 24 * 60 * 60;
const place = (i: number) => PLACES[i] ?? `${i + 1}th`;
const label = (e: Entrant) => (e.tag === 'Name' ? e.values[0] : short(e.values[0]));

export function DrawPage() {
  const { id = '' } = useParams();
  const drawId = useMemo(() => (/^\d+$/.test(id) ? BigInt(id) : 0n), [id]);
  const { state, error, refresh } = useDraw(drawId);
  const { wallet } = useWallet();
  const now = useNow();
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  if (error && !state) return <main className={s.page}><p className={s.error}>{error.includes('#1') ? 'There is no draw with that number.' : error}</p></main>;
  if (!state) return <main className={s.page}><p className={s.empty}>Loading draw {id}…</p></main>;

  const { draw, entrants, winners, unpaid } = state;
  const closesAt = Number(draw.closes_at);
  const roundAt = timeOf(Number(draw.round));
  const status = draw.status.tag;
  const open = status === 'Open' && now < closesAt;
  const waiting = status === 'Open' && now >= closesAt && now < roundAt;
  const ready = status === 'Open' && now >= closesAt && now >= roundAt;
  const mine = wallet?.address === draw.creator;
  const prize = draw.prize_token ? draw.prize_amount : 0n;
  const myPos = wallet ? entrants.findIndex((e) => e.tag === 'Account' && e.values[0] === wallet.address) : -1;
  const won = new Set(winners);
  const unit = draw.prize_token === NETWORK.xlm ? 'XLM' : 'tokens';
  const reclaimAt = Number(draw.drawn_at) + CLAIM_WINDOW;

  const act = async (name: string, build: () => Promise<{ signAndSend: () => Promise<any> }>) => {
    setBusy(name);
    setFailure(null);
    try {
      const { hash } = await send(await build());
      setLastTx(hash ?? null);
      await refresh();
    } catch (e) {
      setFailure(explain(e));
    } finally {
      setBusy(null);
    }
  };
  const client = () => writer(wallet!);

  const pill = status === 'Drawn' ? 'Drawn' : status === 'Cancelled' ? 'Cancelled' : open ? 'Entries open' : waiting ? 'Waiting for drand' : 'Ready to draw';
  const shown = entrants.map((e, i) => ({ e, i })).filter(({ e }) => !query || e.values[0].toLowerCase().includes(query.toLowerCase()));

  return (
    <main className={s.page}>
      <header className={s.head}>
        <div>
          <span className={`${s.pill} ${status === 'Drawn' ? s.done : status === 'Cancelled' ? s.off : ''}`}>
            <i /> Draw {draw.id.toString()} · {pill}
          </span>
          <h1 className={s.h1}>{draw.title}</h1>
          <div className={s.meta}>
            <span>By {mine ? 'you' : short(draw.creator)}</span>
            <span>{draw.entrants.toLocaleString()} {draw.kind.tag === 'Names' ? 'name' : 'wallet'}{draw.entrants === 1 ? '' : 's'}</span>
            <span>{draw.winners} winner{draw.winners === 1 ? '' : 's'}</span>
            {prize > 0n && (
              <span>
                {xlm(prize)} {unit} each, {status === 'Open' ? 'held by the contract' : status === 'Drawn' ? (unpaid.length ? `${unpaid.length} still to collect` : 'paid at the draw') : 'returned to the organizer'}
              </span>
            )}
          </div>
        </div>
        <WalletChip />
      </header>

      <div className={s.grid}>
        <div>
          <ol className={s.rail}>
            <li data-state={open ? 'now' : 'done'}>
              <small>1 · entries</small>
              <b>{status === 'Cancelled' ? 'Cancelled' : open ? 'Open' : 'Closed'}</b>
              <span>{status === 'Cancelled' ? 'before they closed' : open ? `close in ${span(closesAt - now)}` : `closed ${when(closesAt)}`}</span>
            </li>
            <li data-state={waiting ? 'now' : open ? 'next' : 'done'}>
              <small>2 · drand round {Number(draw.round).toLocaleString()}</small>
              <b>{status === 'Cancelled' ? 'Not used' : now >= roundAt ? 'Published' : 'Not yet drawn by drand'}</b>
              <span>{status === 'Cancelled' ? '–' : now >= roundAt ? `at ${clock(roundAt)}` : `in ${span(roundAt - now)}`}</span>
            </li>
            <li data-state={ready ? 'now' : status === 'Drawn' ? 'done' : 'next'}>
              <small>3 · the draw</small>
              <b>{status === 'Drawn' ? 'Done' : status === 'Cancelled' ? 'Cancelled' : 'Anyone can run it'}</b>
              <span>{status === 'Drawn' ? `on ${when(Number(draw.drawn_at))}` : status === 'Cancelled' ? '–' : ready ? 'ready now' : 'after the round'}</span>
            </li>
          </ol>

          {status === 'Drawn' && (
            <>
              <ul className={s.winners}>
                {winners.map((w, i) => {
                  const e = entrants[w];
                  const owed = e?.tag === 'Account' && unpaid.includes(e.values[0]);
                  return (
                    <li key={w}>
                      <span className={s.place}>{place(i)}</span>
                      <span className={s.who}>
                        {e ? label(e) : `#${w + 1}`} <span className={s.pos}>entry #{w + 1}</span>
                      </span>
                      {prize > 0n &&
                        (owed ? (
                          wallet ? (
                            <button className={s.payout} disabled={!!busy} onClick={() => act('claim', () => client().claim({ id: draw.id, winner: e.values[0] }))}>
                              {busy === 'claim' ? 'Sending…' : `Send ${xlm(prize)} ${unit}`}
                            </button>
                          ) : (
                            <span className={s.paid}>unpaid, claimable</span>
                          )
                        ) : (
                          <span className={s.paid}>paid {xlm(prize)} {unit}</span>
                        ))}
                    </li>
                  );
                })}
                {winners.length === 0 && <li>Nobody entered, so the prize went back to the creator.</li>}
              </ul>
              <Verify draw={draw} winners={winners} />
            </>
          )}

          <section className={s.section}>
            <h2>Entrants</h2>
            {entrants.length > 12 && <input className={s.search} placeholder="Find a name or address" value={query} onChange={(e) => setQuery(e.target.value)} />}
            {entrants.length === 0 ? (
              <p className={s.empty}>{draw.kind.tag === 'Wallets' ? 'Nobody has joined yet.' : 'No names yet.'}</p>
            ) : (
              <ul className={s.entrants}>
                {shown.slice(0, 600).map(({ e, i }) => (
                  <li key={i} data-won={won.has(i)} data-me={i === myPos} title={e.values[0]}>
                    <small>#{i + 1}</small>
                    <span>{label(e)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className={s.panel}>
          {open && draw.kind.tag === 'Wallets' && (
            <>
              <h3>{myPos >= 0 ? `You’re in, entry #${myPos + 1}` : 'Join this draw'}</h3>
              <p>One entry per account. Entries close {when(closesAt)}.</p>
              {myPos < 0 &&
                (wallet ? (
                  <button className={s.big} disabled={!!busy} onClick={() => act('join', () => client().join({ id: draw.id, entrant: wallet.address }))}>
                    {busy === 'join' ? 'Joining…' : 'Join'}
                  </button>
                ) : (
                  <WalletChip label="Connect to join" />
                ))}
            </>
          )}
          {open && draw.kind.tag === 'Names' && (
            <>
              <h3>Entries close in {span(closesAt - now)}</h3>
              <p>The organizer’s list is final from then on. The result comes from drand round {Number(draw.round).toLocaleString()}.</p>
            </>
          )}
          {waiting && (
            <>
              <h3>drand round in {span(roundAt - now)}</h3>
              <p>Entries are closed. The number that decides this draw is published at {clock(roundAt)}, and nobody can know it before then.</p>
            </>
          )}
          {ready && (
            <>
              <h3>Ready to draw</h3>
              <p>drand has published round {Number(draw.round).toLocaleString()}. Anyone can run the draw; Stellar checks the round before it picks.</p>
              {wallet ? (
                <button className={s.big} disabled={!!busy} onClick={() => act('draw', () => runDraw(client(), draw))}>
                  {busy === 'draw' ? 'Drawing…' : 'Run the draw'}
                </button>
              ) : (
                <WalletChip label="Connect to run it" />
              )}
            </>
          )}
          {status === 'Drawn' && (
            <>
              <h3>{winners.length ? 'Winners picked' : 'No entrants'}</h3>
              <p>Picked on {when(Number(draw.drawn_at))} from drand round {Number(draw.round).toLocaleString()}.</p>
              {wallet && unpaid.includes(wallet.address) && (
                <button className={s.big} disabled={!!busy} onClick={() => act('claim', () => client().claim({ id: draw.id, winner: wallet.address }))}>
                  {busy === 'claim' ? 'Claiming…' : `Claim ${xlm(prize)} ${unit}`}
                </button>
              )}
              {unpaid.length > 0 && (
                <p>
                  {unpaid.length} prize{unpaid.length === 1 ? '' : 's'} couldn’t be paid at the draw and wait{unpaid.length === 1 ? 's' : ''} in the contract.
                  Anyone can send one once the winner’s account can receive it.
                  {mine && (now < reclaimAt ? ` You can take unclaimed prizes back from ${when(reclaimAt)}.` : ' The claim window is over.')}
                </p>
              )}
              {mine && unpaid.length > 0 && now >= reclaimAt && (
                <button className={s.quiet} disabled={!!busy} onClick={() => act('reclaim', () => client().reclaim({ id: draw.id }))}>
                  {busy === 'reclaim' ? 'Taking back…' : `Take back ${xlm(prize * BigInt(unpaid.length))} ${unit}`}
                </button>
              )}
            </>
          )}
          {status === 'Cancelled' && (
            <>
              <h3>Cancelled</h3>
              <p>The organizer cancelled before entries closed{prize > 0n ? ', and the prize went back to them' : ''}.</p>
            </>
          )}

          {mine && open && (
            <>
            <p className={s.note}>Closing early stops new entries. The result still comes from round {Number(draw.round).toLocaleString()} at {clock(roundAt)}, fixed when the draw was made.</p>
            <div className={s.row}>
              <button className={s.quiet} disabled={!!busy} onClick={() => act('close', () => client().close({ id: draw.id }))}>
                Close entries now
              </button>{' '}
              <button className={`${s.quiet} ${s.danger}`} disabled={!!busy} onClick={() => act('cancel', () => client().cancel({ id: draw.id }))}>
                Cancel draw
              </button>
            </div>
            </>
          )}
          <button className={s.link} onClick={() => navigator.clipboard.writeText(location.href)}>
            Copy link to this draw
          </button>
          {failure && <p className={s.error}>{failure}</p>}
          {lastTx && (
            <a className={s.tx} href={`${EXPLORER}/tx/${lastTx}`} target="_blank" rel="noreferrer">
              Sent: {lastTx.slice(0, 10)}…
            </a>
          )}
          <Link className={s.tx} to="/draws">
            All draws
          </Link>
        </aside>
      </div>
    </main>
  );
}
