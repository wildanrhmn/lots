import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { roundAt as roundNow, runDraw, timeOf } from '@lots/sdk';
import { ConnectDialog } from '../components/Connect';
import { Verify } from '../components/Verify';
import { useDraw } from '../hooks/useDraw';
import { useNow } from '../hooks/useNow';
import { useWallet } from '../hooks/useWallet';
import { EXPLORER, NETWORK } from '../lib/config';
import { clock, short, when, xlm } from '../lib/format';
import { explain, send, writer, type Entrant } from '../lib/lots';
import s from './DrawPage.module.css';

const PLACES = ['1st', '2nd', '3rd'];
const CLAIM_WINDOW = 30 * 24 * 60 * 60;
const place = (i: number) => PLACES[i] ?? `${i + 1}th`;
const label = (e: Entrant) => (e.tag === 'Name' ? e.values[0] : short(e.values[0]));

/** "2:41", "1:02:41", "3 d 04 h" for the big countdowns. */
function countdown(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  if (t >= 86400) return `${Math.floor(t / 86400)} d ${String(Math.floor((t % 86400) / 3600)).padStart(2, '0')} h`;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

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
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);

  if (error && !state)
    return (
      <main className={s.page}>
        <p className={s.message}>{error.includes('#1') ? 'There is no draw with that number.' : error}</p>
        <Link className={s.back} to="/draws">
          See all draws
        </Link>
      </main>
    );
  if (!state)
    return (
      <main className={s.page}>
        <p className={s.message}>
          <i className={s.spin} aria-hidden="true" /> Loading draw {id}…
        </p>
      </main>
    );

  const { draw, entrants, winners, unpaid } = state;
  const round = Number(draw.round);
  const closesAt = Number(draw.closes_at);
  const roundAt = timeOf(round);
  const status = draw.status.tag;
  const open = status === 'Open' && now < closesAt;
  const waiting = status === 'Open' && now >= closesAt && now < roundAt;
  const ready = status === 'Open' && now >= closesAt && now >= roundAt;
  const mine = wallet?.address === draw.creator;
  const prize = draw.prize_token ? draw.prize_amount : 0n;
  const myPos = wallet ? entrants.findIndex((e) => e.tag === 'Account' && e.values[0] === wallet.address) : -1;
  const won = new Map(winners.map((w, i) => [w, i]));
  const unit = draw.prize_token === NETWORK.xlm ? 'XLM' : 'tokens';
  const reclaimAt = Number(draw.drawn_at) + CLAIM_WINDOW;
  const drandAt = roundNow(now);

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
  const needWallet = (text: string) => (
    <button className={s.big} onClick={() => setConnecting(true)}>
      {text}
    </button>
  );
  const copy = async () => {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const pill = status === 'Drawn' ? 'Drawn' : status === 'Cancelled' ? 'Cancelled' : open ? 'Entries open' : waiting ? 'Waiting for drand' : 'Ready to draw';
  const shown = entrants.map((e, i) => ({ e, i })).filter(({ e }) => !query || e.values[0].toLowerCase().includes(query.toLowerCase()));
  const step = status === 'Drawn' ? 3 : ready ? 2 : waiting ? 1 : 0;

  return (
    <main className={s.page}>
      <header className={s.head}>
        <span className={`${s.chip} ${status === 'Cancelled' ? s.off : ''}`}>
          Draw {draw.id.toString()} · {pill}
        </span>
        <h1 className={s.h1}>{draw.title}</h1>
        <p className={s.meta}>
          <span>By {mine ? 'you' : short(draw.creator)}</span>
          <span>
            {draw.entrants.toLocaleString('en-US')} {draw.kind.tag === 'Names' ? 'name' : 'wallet'}
            {draw.entrants === 1 ? '' : 's'}
          </span>
          <span>
            {draw.winners} winner{draw.winners === 1 ? '' : 's'}
          </span>
          {prize > 0n && (
            <span>
              {xlm(prize)} {unit} each
            </span>
          )}
        </p>
      </header>

      <div className={s.grid}>
        <div className={s.main}>
          {/* the stage changes with the draw's state */}
          <section className={`${s.stage} ${status === 'Cancelled' ? s.cancelled : ''}`} aria-live="polite">
            {open && (
              <>
                <span className={s.kicker}>Entries close in</span>
                <b className={s.count}>{countdown(closesAt - now)}</b>
                <p className={s.say}>
                  {draw.kind.tag === 'Wallets'
                    ? myPos >= 0
                      ? `You’re in, entry #${myPos + 1}. One entry per account.`
                      : `One entry per account, until ${when(closesAt)}.`
                    : `The organizer’s list of ${draw.entrants.toLocaleString('en-US')} is final from ${when(closesAt)}.`}{' '}
                  Then drand round {round.toLocaleString('en-US')} decides it.
                </p>
                {draw.kind.tag === 'Wallets' &&
                  myPos < 0 &&
                  (wallet ? (
                    <button className={s.big} disabled={!!busy} onClick={() => act('join', () => client().join({ id: draw.id, entrant: wallet.address }))}>
                      {busy === 'join' ? 'Joining…' : 'Join this draw'}
                    </button>
                  ) : (
                    needWallet('Connect to join')
                  ))}
                {mine && (
                  <div className={s.owner}>
                    <button className={s.ghost} disabled={!!busy} onClick={() => act('close', () => client().close({ id: draw.id }))}>
                      {busy === 'close' ? 'Closing…' : 'Close entries now'}
                    </button>
                    <button className={`${s.ghost} ${s.danger}`} disabled={!!busy} onClick={() => act('cancel', () => client().cancel({ id: draw.id }))}>
                      {busy === 'cancel' ? 'Cancelling…' : 'Cancel draw'}
                    </button>
                    <span>Closing early stops new entries. The round stays {round.toLocaleString('en-US')}, fixed when the draw was made.</span>
                  </div>
                )}
              </>
            )}

            {waiting && (
              <>
                <span className={s.kicker}>drand round {round.toLocaleString('en-US')} lands in</span>
                <b className={s.count}>{countdown(roundAt - now)}</b>
                <p className={s.say}>
                  Entries are closed. drand is at round {drandAt.toLocaleString('en-US')}, {Math.max(0, round - drandAt).toLocaleString('en-US')} to go. Nobody
                  can know the number before {clock(roundAt)}.
                </p>
              </>
            )}

            {ready && (
              <>
                <span className={s.kicker}>drand published round {round.toLocaleString('en-US')}</span>
                <b className={`${s.count} ${s.word}`}>Ready to draw</b>
                <p className={s.say}>Anyone can run it. Stellar checks drand’s signature, then picks {prize > 0n ? 'and pays ' : ''}the winners in one transaction.</p>
                {wallet ? (
                  <button className={s.big} disabled={!!busy} onClick={() => act('draw', () => runDraw(client(), draw))}>
                    {busy === 'draw' ? 'Drawing…' : 'Run the draw'}
                  </button>
                ) : (
                  needWallet('Connect to run it')
                )}
              </>
            )}

            {status === 'Drawn' && (
              <>
                <span className={s.kicker}>
                  Picked {when(Number(draw.drawn_at))} from drand round {round.toLocaleString('en-US')}
                </span>
                {winners.length === 0 ? (
                  <b className={`${s.count} ${s.word}`}>No entrants</b>
                ) : (
                  <ol className={s.winners}>
                    {winners.map((w, i) => {
                      const e = entrants[w];
                      const owed = e?.tag === 'Account' && unpaid.includes(e.values[0]);
                      return (
                        <li key={w} style={{ animationDelay: `${Math.min(i, 12) * 120}ms` }}>
                          <span className={s.place}>{place(i)}</span>
                          <span className={s.who} title={e?.values[0]}>
                            {e ? label(e) : `#${w + 1}`}
                          </span>
                          <span className={s.pos}>
                            entry #{w + 1}
                            {e?.tag === 'Account' && e.values[0] === wallet?.address ? ' · you' : ''}
                          </span>
                          {prize > 0n &&
                            (owed ? (
                              wallet ? (
                                <button className={s.send} disabled={!!busy} onClick={() => act('claim', () => client().claim({ id: draw.id, winner: e.values[0] }))}>
                                  {busy === 'claim' ? 'Sending…' : `Send ${xlm(prize)} ${unit}`}
                                </button>
                              ) : (
                                <span className={s.paid}>waiting to be sent</span>
                              )
                            ) : (
                              <span className={s.paid}>
                                paid {xlm(prize)} {unit}
                              </span>
                            ))}
                        </li>
                      );
                    })}
                  </ol>
                )}
                {winners.length === 0 && prize > 0n && <p className={s.say}>Nobody entered, so the prize went back to the organizer.</p>}
                {wallet && unpaid.includes(wallet.address) && (
                  <button className={s.big} disabled={!!busy} onClick={() => act('claim', () => client().claim({ id: draw.id, winner: wallet.address }))}>
                    {busy === 'claim' ? 'Claiming…' : `Claim ${xlm(prize)} ${unit}`}
                  </button>
                )}
                {unpaid.length > 0 && (
                  <p className={s.say}>
                    {unpaid.length} prize{unpaid.length === 1 ? '' : 's'} couldn’t be paid at the draw and wait{unpaid.length === 1 ? 's' : ''} in the contract.
                    Anyone can send one once the winner’s account can receive it.
                    {mine && (now < reclaimAt ? ` You can take unclaimed prizes back from ${when(reclaimAt)}.` : ' The claim window is over.')}
                  </p>
                )}
                {mine && unpaid.length > 0 && now >= reclaimAt && (
                  <button className={s.ghost} disabled={!!busy} onClick={() => act('reclaim', () => client().reclaim({ id: draw.id }))}>
                    {busy === 'reclaim' ? 'Taking back…' : `Take back ${xlm(prize * BigInt(unpaid.length))} ${unit}`}
                  </button>
                )}
              </>
            )}

            {status === 'Cancelled' && (
              <>
                <span className={s.kicker}>Before entries closed</span>
                <b className={`${s.count} ${s.word}`}>Cancelled</b>
                <p className={s.say}>The organizer cancelled while nobody could know the result{prize > 0n ? ', and the prize went back to them' : ''}.</p>
              </>
            )}

            {failure && (
              <p className={s.error} role="alert">
                {failure}
              </p>
            )}
            {lastTx && (
              <a className={s.tx} href={`${EXPLORER}/tx/${lastTx}`} target="_blank" rel="noreferrer">
                Sent: {lastTx.slice(0, 10)}… ↗
              </a>
            )}

            {status !== 'Cancelled' && (
              <ol className={s.steps}>
                {[
                  ['Entries close', status === 'Open' && open ? clock(closesAt) : `closed ${clock(closesAt)}`],
                  [`Round ${round.toLocaleString('en-US')}`, now >= roundAt ? `landed ${clock(roundAt)}` : clock(roundAt)],
                  ['The draw', status === 'Drawn' ? 'done' : 'anyone runs it'],
                ].map(([b, t], i) => (
                  <li key={i} data-state={i < step ? 'done' : i === step ? 'now' : 'next'}>
                    <b>{b}</b>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {status === 'Drawn' && <Verify draw={draw} winners={winners} />}

          <section className={s.entrants} aria-labelledby="entrants-title">
            <div className={s.bar}>
              <h2 id="entrants-title">
                Entrants <em>{entrants.length.toLocaleString('en-US')}</em>
              </h2>
              {entrants.length > 12 && (
                <input className={s.search} placeholder="Find a name or address" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find an entrant" />
              )}
            </div>
            {entrants.length === 0 ? (
              <p className={s.none}>{status !== 'Open' ? 'Nobody entered.' : draw.kind.tag === 'Wallets' ? 'Nobody has joined yet. Share the link to fill it up.' : 'No names yet.'}</p>
            ) : (
              <ul className={s.list}>
                {shown.slice(0, 600).map(({ e, i }) => (
                  <li key={i} data-won={won.has(i)} data-me={i === myPos} title={e.values[0]}>
                    <small>{won.has(i) ? place(won.get(i)!) : `#${i + 1}`}</small>
                    <span>{label(e)}</span>
                  </li>
                ))}
              </ul>
            )}
            {shown.length > 600 && <p className={s.none}>Showing 600 of {shown.length.toLocaleString('en-US')}. Search to find the rest.</p>}
          </section>
        </div>

        <aside className={s.side}>
          <dl className={s.facts}>
            <dt>Organizer</dt>
            <dd>
              <a href={`${EXPLORER}/account/${draw.creator}`} target="_blank" rel="noreferrer">
                {mine ? 'You' : short(draw.creator)} ↗
              </a>
            </dd>
            <dt>Entries</dt>
            <dd>{draw.kind.tag === 'Names' ? 'A list of names' : 'Anyone with a wallet'}</dd>
            <dt>Closes</dt>
            <dd>{when(closesAt)}</dd>
            <dt>drand round</dt>
            <dd>
              {round.toLocaleString('en-US')}, at {clock(roundAt)}
            </dd>
            {prize > 0n && (
              <>
                <dt>Prize</dt>
                <dd>
                  {xlm(prize)} {unit} × {draw.winners}
                  {status === 'Open' ? ', held by the contract' : status === 'Drawn' ? (unpaid.length ? `, ${unpaid.length} still to send` : ', paid') : ', returned'}
                </dd>
              </>
            )}
            <dt>Contract</dt>
            <dd>
              <a href={`${EXPLORER}/contract/${NETWORK.lots}`} target="_blank" rel="noreferrer">
                {short(NETWORK.lots)} ↗
              </a>
            </dd>
          </dl>
          <button className={s.copy} onClick={copy}>
            {copied ? 'Link copied' : 'Copy link to this draw'}
          </button>
          <Link className={s.back} to="/draws">
            All draws
          </Link>
        </aside>
      </div>
      {connecting && <ConnectDialog onClose={() => setConnecting(false)} />}
    </main>
  );
}
