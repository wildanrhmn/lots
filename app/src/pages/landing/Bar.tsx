import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useWallet } from '../../hooks/useWallet';
import { short } from '../../lib/format';
import { Wordmark } from '../../ui/Wordmark';
import s from './Bar.module.css';

/** On the landing it appears once the ink panel has covered the hero; elsewhere it's always there. */
export function Bar({ always = false }: { always?: boolean }) {
  const [shown, setShown] = useState(always);
  const { wallet } = useWallet();
  const here = useLocation().pathname;
  useEffect(() => {
    if (always) return;
    const on = () => setShown(window.scrollY > window.innerHeight * 0.9);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [always]);

  return (
    <header className={`${s.bar} ${shown ? s.shown : ''}`} inert={!shown}>
      {always ? (
        <Link to="/" className={s.home} aria-label="Lots home">
          <Wordmark ball="var(--yellow)" core="var(--coal)" />
        </Link>
      ) : (
        <a href="#top" className={s.home} onClick={() => window.scrollTo({ top: 0 })}>
          <Wordmark ball="var(--yellow)" core="var(--coal)" />
        </a>
      )}
      <NavLink to="/draws" className={s.mid}>
        Draws
      </NavLink>
      <div className={s.end}>
        <NavLink to="/developers" className={s.dev} aria-label="Developers">
          Dev
        </NavLink>
        {wallet && always && (
          <span className={s.who} title={wallet.address}>
            <i /> {short(wallet.address)}
          </span>
        )}
        {here !== '/new' && (
          <Link to="/new" className={s.cta}>
            Start a draw
          </Link>
        )}
      </div>
    </header>
  );
}
