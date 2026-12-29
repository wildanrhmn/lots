import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { roundFor, timeOf } from '@lots/sdk';
import { WalletChip } from '../components/Connect';
import { useNow } from '../hooks/useNow';
import { useWallet } from '../hooks/useWallet';
import { clock, when } from '../lib/format';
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

  const names = useMemo(() => namesText.split('\n').map((n) => n.trim()).filter(Boolean), [namesText]);
  const closesAt = closeIn === 'custom' ? (custom ? Math.floor(new Date(custom).getTime() / 1000) : 0) : Math.floor(now) + closeIn;
  const round = closesAt ? roundFor(closesAt) : 0;
  const paid = kind === 'Wallets' && prizeOn;
  const maxWinners = paid ? 25 : 100;

  const problem = (() => {
    if (!title.trim()) return 'Give the draw a title.';
    if (title.length > 80) return 'Keep the title under 80 characters.';
    if (kind === 'Names' && names.length === 0) return 'Add at least one name.';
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

  return (
    <main className={s.page}>
      <div>
        <h1 className={s.h1}>Start a draw</h1>
        <p className={s.sub}>
          You set the rules now. The result comes later, from a drand round that hasn’t happened yet, so nobody can steer it.
        </p>

        <label className={s.field}>
          <span className={s.label}>Title</span>
          <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Launch week giveaway" maxLength={80} />
        </label>

        <div className={s.field}>
          <span className={s.label}>Who’s in</span>
          <div className={s.seg}>
            <button type="button" aria-pressed={kind === 'Names'} onClick={() => setKind('Names')}>
              <b>A list of names</b>
              <span>You paste the entrants. Good for teams, classes, savings circles.</span>
            </button>
            <button type="button" aria-pressed={kind === 'Wallets'} onClick={() => setKind('Wallets')}>
              <b>Anyone with a wallet</b>
              <span>People join with their own Stellar account, once each.</span>
            </button>
          </div>
        </div>

        {kind === 'Names' && (
          <label className={s.field}>
            <span className={s.label}>Names, one per line</span>
            <textarea className={s.textarea} value={namesText} onChange={(e) => setNamesText(e.target.value)} placeholder={'Ada\nGrace\nLinus'} />
            <span className={s.hint}>{names.length.toLocaleString()} entrants. Order counts: positions are what the draw picks.</span>
          </label>
        )}

        <label className={s.field}>
          <span className={s.label}>Winners</span>
          <input className={`${s.input} ${s.num}`} type="number" min={1} max={maxWinners} value={winners} onChange={(e) => setWinners(Number(e.target.value))} />
          <span className={s.hint}>Picked in order. Choose everyone to get a full random order.</span>
        </label>

        <div className={s.field}>
          <span className={s.label}>Entries close</span>
          <div className={s.chips}>
            {CLOSES.map((c) => (
              <button type="button" key={c.secs} aria-pressed={closeIn === c.secs} onClick={() => setCloseIn(c.secs)}>
                {c.label}
              </button>
            ))}
            <button type="button" aria-pressed={closeIn === 'custom'} onClick={() => setCloseIn('custom')}>
              Pick a time
            </button>
          </div>
          {closeIn === 'custom' && <input className={s.input} type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} />}
        </div>

        {kind === 'Wallets' && (
          <div className={s.field}>
            <label className={s.toggle}>
              <input type="checkbox" checked={prizeOn} onChange={(e) => setPrizeOn(e.target.checked)} />
              Pay each winner a prize
            </label>
            {prizeOn && (
              <div className={s.row}>
                <input className={`${s.input} ${s.num}`} type="number" min={0} step="any" value={prize} onChange={(e) => setPrize(e.target.value)} />
                <span>XLM per winner, {(Number(prize) * winners || 0).toLocaleString()} XLM held by the contract until the draw</span>
              </div>
            )}
          </div>
        )}

        <div className={s.row}>
          {wallet ? (
            <button className={s.submit} disabled={!!problem || !!progress} onClick={create}>
              Create draw
            </button>
          ) : (
            <WalletChip label="Connect a wallet to create" />
          )}
          {problem && !progress && <span className={s.hint}>{problem}</span>}
        </div>
        {progress && <div className={s.progress}>{progress}…</div>}
        {error && <p className={s.error}>{error}</p>}
      </div>

      <aside className={s.card}>
        <h2 className={s.cardTitle}>{title.trim() || 'Your draw'}</h2>
        <ol className={s.steps}>
          <li>
            <i>1</i>
            <div>
              <b>Entries close {closesAt ? when(closesAt) : 'at the time you pick'}</b>
              <span>{kind === 'Names' ? `${names.length} names, fixed from then on.` : 'People join until then.'}</span>
            </div>
          </li>
          <li>
            <i>2</i>
            <div>
              <b>drand round {round ? round.toLocaleString() : '…'} lands</b>
              <span>{round ? `At ${clock(timeOf(round))}. Its number doesn’t exist before then, anywhere.` : 'A minute after entries close.'}</span>
            </div>
          </li>
          <li>
            <i>3</i>
            <div>
              <b>Anyone runs the draw</b>
              <span>
                Stellar checks drand’s signature and picks {winners} winner{winners === 1 ? '' : 's'}
                {paid ? ', paying each one in the same transaction.' : '.'}
              </span>
            </div>
          </li>
        </ol>
      </aside>
    </main>
  );
}
