import { useState, type ReactNode } from 'react';
import { useBeacon } from '../../hooks/useBeacon';
import s from './Faq.module.css';

function DrandNow() {
  const live = useBeacon();
  if (!live) return <span className={s.now}>Looking for drand’s latest round…</span>;
  return (
    <span className={s.now}>
      <i className={live.verified ? s.ok : s.bad} key={live.round} />
      Right now: round {live.round.toLocaleString('en-US')}, {live.verified ? 'signature checked' : 'signature failed'} in{' '}
      {live.verifyMs.toFixed(0)} ms in this browser
    </span>
  );
}

const QA: { q: string; a: ReactNode }[] = [
  {
    q: 'Do entrants need a crypto wallet?',
    a: 'Not for a names draw: the organizer pastes the list. For a wallet draw, each person joins with a Stellar account, which is what lets prizes be paid automatically.',
  },
  {
    q: 'How do I check a result myself?',
    a: 'Open the draw’s page. It fetches the round from drand, checks the signature against drand’s public key and runs the pick again in your browser, then compares it with the winners on Stellar.',
  },
  {
    q: 'Who runs the draw?',
    a: 'Anyone, once drand publishes the round: the organizer, an entrant, or a keeper script. The result is the same whoever sends it.',
  },
  {
    q: 'Can the organizer cancel if they don’t like who joined?',
    a: 'Only before entries close, when nobody can know the result yet. After that there is no cancel, and anyone can run the draw.',
  },
  {
    q: 'What if a winner can’t receive the prize?',
    a: 'Their share stays in the contract, and anyone can send it on once their account can receive it. After 30 days, the organizer can take back whatever is still unclaimed.',
  },
  {
    q: 'What if drand stops?',
    a: (
      <>
        The draw waits. Lots never falls back to a weaker source, so a stalled beacon can delay a result but not change it.
        <DrandNow />
      </>
    ),
  },
  {
    q: 'Is it live on mainnet?',
    a: 'Not yet. The contracts run on Stellar testnet with the same code that would run on mainnet, and the drand rounds are the real ones.',
  },
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section className={s.faq} aria-labelledby="faq-title">
      <div className={s.side}>
        <span className={s.chip}>Questions</span>
        <h2 id="faq-title" className={s.h2}>
          Before
          <br />
          you draw.
        </h2>
      </div>
      <ul className={s.list}>
        {QA.map((x, i) => {
          const on = i === open;
          return (
            <li key={x.q} className={on ? s.on : ''}>
              <h3>
                <button aria-expanded={on} aria-controls={`faq-${i}`} onClick={() => setOpen(on ? -1 : i)}>
                  <span>{x.q}</span>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              </h3>
              <div id={`faq-${i}`} className={s.answer} role="region" inert={!on}>
                <div>
                  <p>{x.a}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
