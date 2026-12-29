import { Link } from 'react-router-dom';
import { Bar } from './landing/Bar';
import { Dev } from './landing/Dev';
import { Faq } from './landing/Faq';
import { End } from './landing/End';
import { Hero } from './landing/Hero';
import { How } from './landing/How';
import { Steer } from './landing/Steer';
import { Uses } from './landing/Uses';
import s from './Landing.module.css';

export function Landing() {
  return (
    <main id="top" className={s.page}>
      <Bar />
      <Hero />
      <section id="lots" className={s.panel}>
        <div className={s.intro}>
          <h2 className={s.h2}>
            Draws nobody
            <br />
            can rig.
          </h2>
          <div className={s.side}>
            <p>
              Lots picks winners with a random number that doesn’t exist yet. Each draw names a future drand round, and Stellar
              checks drand’s signature before it picks anyone.
            </p>
            <Link to="/new" className={s.cta}>
              Start a draw
            </Link>
          </div>
        </div>
        <How />
        <Steer />
        <Uses />
        <Dev />
        <Faq />
        <End />
      </section>
    </main>
  );
}
