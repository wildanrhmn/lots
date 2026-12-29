import { useState } from 'react';
import s from './How.module.css';

/** Negative delay that lines a 3 s CSS loop up with drand's rounds (they land on unix seconds divisible by 3). */
function useRoundPhase() {
  const [delay] = useState(() => `-${Date.now() % 3000}ms`);
  return delay;
}

function Seal() {
  return (
    <svg viewBox="0 0 240 240" className={s.shape} aria-hidden="true">
      <defs>
        <radialGradient id="seal-ball">
          <stop offset="0" stopColor="var(--coal)" />
          <stop offset="1" stopColor="var(--yellow)" />
        </radialGradient>
      </defs>
      <path
        className={s.spin}
        d="M120 22c44 2 88 26 96 70 8 46-20 100-66 118-46 18-104 4-122-40-18-44 6-104 44-130 14-10 30-18 48-18z"
        fill="none"
        stroke="var(--yellow)"
        strokeWidth="2"
      />
      <circle cx="120" cy="120" r="50" fill="url(#seal-ball)" />
    </svg>
  );
}

function Wait({ delay }: { delay: string }) {
  return (
    <svg viewBox="0 0 240 240" className={s.shape} aria-hidden="true">
      <defs>
        <radialGradient id="wait-ring">
          <stop offset="0.45" stopColor="var(--yellow)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--yellow)" stopOpacity="0.08" />
        </radialGradient>
        <mask id="wait-hole">
          <rect width="240" height="240" fill="#fff" />
          <rect className={s.spinBack} x="86" y="86" width="68" height="68" rx="22" fill="#000" />
        </mask>
      </defs>
      <circle cx="120" cy="120" r="92" fill="url(#wait-ring)" mask="url(#wait-hole)" />
      <circle cx="120" cy="120" r="112" fill="none" stroke="var(--yellow)" strokeOpacity="0.18" strokeWidth="2" />
      <circle
        className={s.arc}
        style={{ animationDelay: delay }}
        cx="120"
        cy="120"
        r="112"
        fill="none"
        stroke="var(--yellow)"
        strokeWidth="2.5"
        strokeLinecap="round"
        pathLength="100"
        transform="rotate(-90 120 120)"
      />
    </svg>
  );
}

function Pick({ delay }: { delay: string }) {
  return (
    <svg viewBox="0 0 240 240" className={s.shape} aria-hidden="true">
      <circle className={s.ripple} style={{ animationDelay: delay }} cx="120" cy="120" r="64" fill="none" stroke="var(--yellow)" strokeWidth="2" />
      <circle cx="120" cy="120" r="64" fill="var(--yellow)" />
      <circle cx="109" cy="109" r="28" fill="var(--coal)" />
    </svg>
  );
}

export function How() {
  const delay = useRoundPhase();
  return (
    <section id="how" className={s.how} aria-labelledby="how-title">
      <span className={s.chip}>How it works</span>
      <h2 id="how-title" className={s.h2}>
        The rules go first.
        <br />
        The number comes after.
      </h2>

      <ol className={s.steps}>
        <li>
          <Seal />
          <h3>Fix the rules</h3>
          <span className={s.chip}>written on Stellar</span>
          <p>Entrants, winners, prize and closing time go on-chain with the drand round that will decide the draw.</p>
        </li>
        <li>
          <Wait delay={delay} />
          <h3>Wait for drand</h3>
          <span className={s.chip}>a new round every 3 s</span>
          <p>That round lands at least a minute after entries close. Until then its number doesn’t exist, for anyone.</p>
        </li>
        <li>
          <Pick delay={delay} />
          <h3>Stellar picks</h3>
          <span className={s.chip}>one transaction</span>
          <p>Anyone can run the draw. The contract checks drand’s signature, then picks and pays the winners.</p>
        </li>
      </ol>
    </section>
  );
}
