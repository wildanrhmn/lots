import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NumberFlow from '@number-flow/react';
import { roundFor, timeOf } from '@lots/sdk';
import { ConnectDialog } from '../components/Connect';
import { useNow } from '../hooks/useNow';
import { useWallet } from '../hooks/useWallet';
import { clock, span, when } from '../lib/format';
import { explain, send, unwrap, writer } from '../lib/lots';
import { NETWORK } from '../lib/config';
import s from './NewDraw.module.css';

type Kind = 'Names' | 'Wallets';
const CLOSES = [
  { label: 'In 3 minutes', secs: 180 },
  { label: 'In 1 hour', secs: 3600 },
  { label: 'In 1 day', secs: 86400 },
];
const BATCH = 200;
const SHOWN_NAMES = 24;

export function NewDraw() {
  const { wallet } = useWallet();
  const navigate = useNavigate();
  const now = useNow();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Kind>('Names');
  const [namesText, setNamesText] = useState('');
  const [winners, setWinners] = useState(1);
  const [closeIn, setCloseIn] = useState<number | 'custom'>(180);
  const [custom, setCustom] = useState('');
  const [prizeOn, setPrizeOn] = useState(false);
  const [prize, setPrize] = useState('10');
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const names = useMemo(() => namesText.split('\n').map((n) => n.trim()).filter(Boolean), [namesText]);
  const closesAt = closeIn === 'custom' ? (custom ? Math.floor(new Date(custom).getTime() / 1000) : 0) : Math.floor(now) + closeIn;
  const round = closesAt ? roundFor(closesAt) : 0;
  const paid = kind === 'Wallets' && prizeOn;
  const maxWinners = Math.min(paid ? 25 : 100, kind === 'Names' && names.length ? names.length : 100);

  const problem = (() => {
    if (!title.trim()) return 'Give the draw a title.';
    if (title.length > 80) return 'Keep the title under 80 characters.';
    if (kind === 'Names' && names.length === 0) return 'Add at least one name.';
    if (kind === 'Names' && names.length > 10_000) return 'A draw holds up to 10,000 names.';
    if (names.some((n) => new TextEncoder().encode(n).length > 64)) return 'Each name must be 64 characters or fewer.';
    if (winners < 1 || winners > maxWinners) return `Choose between 1 and ${maxWinners} winners.`;
    if (!closesAt || closesAt <= now + 30) return 'Pick a closing time in the future.';
    if (paid && !(Number(prize) > 0)) return 'Set a prize above zero.';
    return null;
  })();

  const create = async () => {
    if (!wallet || problem) return;
    setError(null);
    const client = writer(wallet);
    try {
      setProgress('Creating the draw: confirm in your wallet');
      const stroops = BigInt(Math.round(Number(prize) * 1e7));
      const { result } = await send(
        await client.create({
          creator: wallet.address,
          title: title.trim(),
          kind: { tag: kind, values: undefined },
          winners,
          closes_at: BigInt(closesAt),
          round: BigInt(round),
          prize: paid ? { token: NETWORK.xlm, amount: stroops } : undefined,
        }),
      );
      const id = unwrap(result);
      if (kind === 'Names') {
        for (let i = 0; i < names.length; i += BATCH) {
          setProgress(`Adding names ${i + 1}–${Math.min(i + BATCH, names.length)} of ${names.length}`);
          await send(await client.add_names({ id, names: names.slice(i, i + BATCH) }));
        }
      }
      navigate(`/d/${id}`);
    } catch (e) {
      setError(explain(e));
      setProgress(null);
    }
  };

  const setCount = (n: number) => setWinners(Math.max(1, Math.min(maxWinners, Math.round(n) || 1)));
  const lands = round ? timeOf(round) : 0;
  const total = Number(prize) * winners || 0;

  return (
    <main className={s.page}>
      <div className={s.form}>
        <span className={s.chip}>New draw</span>
        <h1 className={s.h1}>Start a draw.</h1>
        <p className={s.sub}>
          You set the rules now. The result comes later, from a drand round that hasn’t happened yet, so nobody can steer it.
        </p>

        <label className={s.field}>
          <span className={s.label}>
            Title <em>{title.length}/80</em>
          </span>
          <input className={s.title} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Launch week giveaway" maxLength={80} />
        </label>

        <div className={s.field}>
          <span className={s.label}>Who’s in</span>
          <div className={s.kinds}>
            <button type="button" aria-pressed={kind === 'Names'} onClick={() => setKind('Names')}>
              <b>A list of names</b>
              <span>You paste the entrants. Good for teams, classes, savings circles.</span>
            </button>
            <button type="button" aria-pressed={kind === 'Wallets'} onClick={() => setKind('Wallets')}>
              <b>Anyone with a wallet</b>
              <span>People join with their own Stellar account, once each. Prizes need this.</span>
            </button>
          </div>
        </div>

        {kind === 'Names' && (
          <label className={s.field}>
            <span className={s.label}>
              Names, one per line <em>{names.length.toLocaleString('en-US')} / 10,000</em>
            </span>
            <textarea className={s.names} value={namesText} onChange={(e) => setNamesText(e.target.value)} placeholder={'Ada\nGrace\nLinus'} />
            <span className={s.hint}>Order counts: the draw picks positions in this list.</span>
          </label>
        )}

        <div className={s.field}>
          <span className={s.label}>
            Winners <em>up to {maxWinners}</em>
          </span>
          <div className={s.stepper}>
            <button type="button" onClick={() => setCount(winners - 1)} disabled={winners <= 1} aria-label="One fewer winner">
              −
            </button>
            <input type="number" min={1} max={maxWinners} value={winners} onChange={(e) => setCount(Number(e.target.value))} aria-label="Winners" />
            <button type="button" onClick={() => setCount(winners + 1)} disabled={winners >= maxWinners} aria-label="One more winner">
              +
            </button>
            {kind === 'Names' && names.length > 1 && names.length <= 100 && (
              <button type="button" className={s.all} aria-pressed={winners === names.length} onClick={() => setCount(names.length)}>
                Draw everyone, in order
              </button>
            )}
          </div>
          <span className={s.hint}>Winners are picked in order, so the draw also ranks them.</span>
        </div>

        <div className={s.field}>
          <span className={s.label}>Entries close</span>
          <div className={s.pills}>
            {CLOSES.map((c) => (
              <button type="button" key={c.secs} aria-pressed={closeIn === c.secs} onClick={() => setCloseIn(c.secs)}>
                {c.label}
              </button>
            ))}
            <button type="button" aria-pressed={closeIn === 'custom'} onClick={() => setCloseIn('custom')}>
              Pick a time
            </button>
          </div>
          {closeIn === 'custom' && (
            <input className={s.when} type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Closing time" />
          )}
        </div>

        {kind === 'Wallets' && (
          <div className={s.field}>
            <span className={s.label}>Prize</span>
            <label className={s.switch}>
              <input type="checkbox" checked={prizeOn} onChange={(e) => setPrizeOn(e.target.checked)} />
              <i aria-hidden="true" />
              Pay each winner when they’re picked
            </label>
            {prizeOn && (
              <div className={s.prize}>
                <input type="number" min={0} step="any" value={prize} onChange={(e) => setPrize(e.target.value)} aria-label="XLM per winner" />
                <span>
                  XLM each · <b>{total.toLocaleString('en-US')} XLM</b> held by the contract until the draw
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className={s.ticket} aria-label="Preview">
        <div className={s.top}>
          <span className={s.tag}>Preview</span>
          <span>Stellar testnet</span>
        </div>
        <h2 className={`${s.name} ${title.trim() ? '' : s.blank}`}>{title.trim() || 'Untitled draw'}</h2>
        <p className={s.facts}>
          {kind === 'Names' ? `${names.length.toLocaleString('en-US')} name${names.length === 1 ? '' : 's'}` : 'Open to any wallet'} ·{' '}
          {winners} winner{winners === 1 ? '' : 's'}
          {paid && total > 0 ? ` · ${Number(prize).toLocaleString('en-US')} XLM each` : ''}
        </p>
        {kind === 'Names' && names.length > 0 && (
          <ul className={s.entrants}>
            {names.slice(0, SHOWN_NAMES).map((n, i) => (
              <li key={i}>{n}</li>
            ))}
            {names.length > SHOWN_NAMES && <li className={s.more}>+{(names.length - SHOWN_NAMES).toLocaleString('en-US')} more</li>}
          </ul>
        )}

        <div className={s.round}>
          <span className={s.small}>Decided by drand round</span>
          <b>
            {round ? (
              <>
                <span className={s.hidden}>{round.toLocaleString('en-US')}</span>
                <NumberFlow value={round} format={{ useGrouping: true }} trend={1} aria-hidden="true" />
              </>
            ) : (
              '—'
            )}
          </b>
          <span className={s.small}>
            {round ? `lands ${when(lands)} · in ${span(lands - now)}` : 'pick a closing time'}
          </span>
          {closeIn !== 'custom' && <span className={s.fine}>It moves forward until you create the draw, then it’s fixed.</span>}
        </div>

        <ol className={s.steps}>
          <li>
            <b>Entries close</b>
            <span>{closesAt ? clock(closesAt) : '—'}</span>
          </li>
          <li>
            <b>Round lands</b>
            <span>{round ? clock(lands) : '—'}</span>
          </li>
          <li>
            <b>Anyone runs it</b>
            <span>{paid ? 'winners paid' : 'one transaction'}</span>
          </li>
        </ol>
      </aside>

      <div className={s.submit}>
        {wallet ? (
          <button className={s.go} disabled={!!problem || !!progress} onClick={create}>
            Create draw
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 10h12M11 5l5 5-5 5" />
            </svg>
          </button>
        ) : (
          <button className={s.go} onClick={() => setConnecting(true)}>
            Connect a wallet to create
          </button>
        )}
        {problem && !progress && <span className={s.hint}>{problem}</span>}
        {progress && (
          <span className={s.progress} role="status">
            <i aria-hidden="true" />
            {progress}…
          </span>
        )}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </div>
      {connecting && <ConnectDialog onClose={() => setConnecting(false)} />}
    </main>
  );
}
