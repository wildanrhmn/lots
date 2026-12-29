import { useState } from 'react';
import { useWallet } from '../hooks/useWallet';
import { explain } from '../lib/lots';
import { short } from '../lib/format';
import s from './Connect.module.css';

export function ConnectDialog({ onClose }: { onClose: () => void }) {
  const { connectDemo, connectBrowser } = useWallet();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'demo' | 'browser') => {
    setError(null);
    if (kind === 'browser') {
      // Close first so the wallet's own window isn't hidden behind this one.
      onClose();
      await connectBrowser().catch(() => {});
      return;
    }
    setBusy('demo');
    try {
      await connectDemo();
      onClose();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={s.backdrop} onClick={onClose}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="connect-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="connect-title">Connect a wallet</h2>
        <p>Lots runs on Stellar testnet. Transactions cost a fraction of a cent in test XLM.</p>
        <button className={s.option} onClick={() => run('demo')} disabled={!!busy}>
          <b>{busy === 'demo' ? 'Funding a demo wallet…' : 'Use a demo wallet'}</b>
          <span>A testnet account made in this browser and funded with test XLM. Nothing to install.</span>
        </button>
        <button className={s.option} onClick={() => run('browser')} disabled={!!busy}>
          <b>Connect a browser wallet</b>
          <span>Freighter, xBull, Lobstr and others, set to testnet.</span>
        </button>
        {error && <div className={s.error}>{error}</div>}
        <button className={s.close} onClick={onClose}>
          Not now
        </button>
      </div>
    </div>
  );
}

/** Shows the connected account, or a button that opens the connect dialog. */
export function WalletChip({ label = 'Connect a wallet' }: { label?: string }) {
  const { wallet, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  if (wallet)
    return (
      <button className={s.chip} onClick={disconnect} title="Disconnect">
        <span className={s.dot} />
        {wallet.kind === 'demo' ? 'Demo wallet' : 'Wallet'} {short(wallet.address)}
      </button>
    );
  return (
    <>
      <button className={s.connect} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && <ConnectDialog onClose={() => setOpen(false)} />}
    </>
  );
}
