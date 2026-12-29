import { Link, NavLink } from 'react-router-dom';
import { useWallet } from '../hooks/useWallet';
import { short } from '../lib/format';
import { Mark } from '../ui/Mark';
import s from './Nav.module.css';

export function Nav() {
  const { wallet } = useWallet();
  return (
    <header className={s.nav}>
      <div className={s.inner}>
        <Link to="/" className={s.brand}>
          <Mark /> Lots
        </Link>
        <nav className={s.links}>
          <NavLink to="/draws">Draws</NavLink>
          <NavLink to="/developers">Developers</NavLink>
        </nav>
        {wallet && (
          <span className={s.who} title={wallet.address}>
            <i /> {short(wallet.address)}
          </span>
        )}
        <Link to="/new" className={s.cta}>
          Start a draw
        </Link>
      </div>
    </header>
  );
}
