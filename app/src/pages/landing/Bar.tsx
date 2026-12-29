import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from '../../ui/Wordmark';
import s from './Bar.module.css';

/** Shown once the ink panel has covered the hero. */
export function Bar() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const on = () => setShown(window.scrollY > window.innerHeight * 0.9);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className={`${s.bar} ${shown ? s.shown : ''}`} inert={!shown}>
      <a href="#top" className={s.home} onClick={() => window.scrollTo({ top: 0 })}>
        <Wordmark ball="var(--yellow)" core="var(--coal)" />
      </a>
      <Link to="/draws" className={s.mid}>
        Draws
      </Link>
      <div className={s.end}>
        <Link to="/developers" className={s.dev}>
          Dev
        </Link>
        <Link to="/new" className={s.cta}>
          Start a draw
        </Link>
      </div>
    </header>
  );
}
