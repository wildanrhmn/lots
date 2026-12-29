import s from './Steer.module.css';
import { useSeen } from './useSeen';

const USES = ['Giveaways', 'Savings circles', 'Allocations', 'Juries', 'Grant reviewers', 'Audit samples', 'Team picks'];

const WAYS = [
  {
    from: 'Organizer’s pick',
    who: 'The organizer',
    why: 'Their own choice, or a screenshot of a random-number site. Everyone else takes their word for it.',
  },
  {
    from: 'Ledger hash or Soroban PRNG',
    who: 'Validators',
    why: 'Soroban’s own docs: the seed is public once a ledger is nominated, and a corrupt validator could bias it.',
  },
  {
    from: 'Commit and reveal',
    who: 'The last to reveal',
    why: 'They see the result before anyone else and can walk away instead of revealing.',
  },
  {
    from: 'Lots · a drand round named in advance',
    who: 'Nobody',
    why: 'The number doesn’t exist until after entries close, and the contract rejects anything drand didn’t sign.',
    us: true,
  },
];

export function Steer() {
  const [ref, seen] = useSeen<HTMLOListElement>();
  const line = USES.map((u) => `${u} — `).join('');
  return (
    <section className={s.wrap} aria-labelledby="steer-title">
      <div className={s.band} aria-label={`Used for: ${USES.join(', ')}`}>
        <div className={s.track} aria-hidden="true">
          <span>{line}</span>
          <span>{line}</span>
        </div>
      </div>

      <header className={s.head}>
        <svg viewBox="0 0 120 120" className={s.badge} aria-hidden="true">
          <circle cx="60" cy="60" r="57" fill="none" stroke="var(--yellow)" strokeWidth="3" />
          <circle cx="60" cy="60" r="34" fill="var(--yellow)" />
          <circle cx="54" cy="54" r="15" fill="var(--coal)" />
        </svg>
        <h2 id="steer-title" className={s.h2}>
          Who can steer
          <br />
          the number?
        </h2>
      </header>

      <ol ref={ref} className={`${s.ways} ${seen ? s.in : ''}`}>
        {WAYS.map((w, i) => (
          <li key={w.from} className={w.us ? s.us : ''} style={{ transitionDelay: `${i * 90}ms` }}>
            <span className={s.chip}>{w.from}</span>
            <h3>{w.who}</h3>
            <p>{w.why}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
