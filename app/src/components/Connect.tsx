import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useWallet } from '../hooks/useWallet';
import { EXPLORER } from '../lib/config';
import { explain } from '../lib/lots';
import { short } from '../lib/format';
import s from './Connect.module.css';

/** Dark modal shell: closes on Escape or a click outside, and takes focus when it opens. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('button:not([data-x])')?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  // portalled: the bar's backdrop blur would otherwise trap position: fixed inside it
  return createPortal(
    <div className={s.backdrop} onClick={onClose}>
      <div ref={box} className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="dialog-title" onClick={(e) => e.stopPropagation()}>
        <button className={s.x} onClick={onClose} aria-label="Close" data-x>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
        <span className={s.chip}>Stellar testnet</span>
        <h2 id="dialog-title">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ConnectDialog({ onClose }: { onClose: () => void }) {
  const { connectDemo, connectBrowser } = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demo = async () => {
    setError(null);
    setBusy(true);
    try {
      await connectDemo();
      onClose();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  };
  const browser = async () => {
    // close first so the wallet's own window isn't hidden behind this one
    onClose();
    await connectBrowser().catch(() => {});
  };

  return (
    <Modal title="Connect a wallet" onClose={onClose}>
      <p>Lots runs on Stellar testnet. Transactions cost a fraction of a cent in test XLM.</p>
      <button className={`${s.option} ${s.lit}`} onClick={demo} disabled={busy}>
        <b>
          {busy && <i className={s.spin} aria-hidden="true" />}
          {busy ? 'Funding a demo wallet…' : 'Use a demo wallet'}
        </b>
        <span>A testnet account made in this browser and funded with test XLM. Nothing to install.</span>
      </button>
      <button className={s.option} onClick={browser} disabled={busy}>
        <b>Connect a browser wallet</b>
        <span>Freighter, xBull, Lobstr and others, set to testnet.</span>
      </button>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}

function AccountDialog({ onClose }: { onClose: () => void }) {
  const { wallet, disconnect } = useWallet();
  const [copied, setCopied] = useState(false);
  if (!wallet) return null;
  const demo = wallet.kind === 'demo';
  return (
    <Modal title={demo ? 'Demo wallet' : 'Your wallet'} onClose={onClose}>
      <code className={s.address}>{wallet.address}</code>
      <div className={s.actions}>
        <button
          className={s.small}
          onClick={async () => {
            await navigator.clipboard.writeText(wallet.address);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
        >
          {copied ? 'Copied' : 'Copy address'}
        </button>
        <a className={s.small} href={`${EXPLORER}/account/${wallet.address}`} target="_blank" rel="noreferrer">
          Explorer ↗
        </a>
      </div>
      <button
        className={s.out}
        onClick={() => {
          disconnect();
          onClose();
        }}
      >
        Disconnect
      </button>
      {demo && <p className={s.note}>The demo wallet’s key only lives in this browser. Disconnecting forgets it for good.</p>}
    </Modal>
  );
}

/** The bar's wallet button: your account when connected, otherwise a way to connect. */
export function WalletButton({ className, idle }: { className?: string; idle?: string }) {
  const { wallet } = useWallet();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`${className ?? ''} ${wallet ? '' : idle ?? ''}`} onClick={() => setOpen(true)} title={wallet?.address} aria-label={wallet ? `Wallet ${short(wallet.address)}` : 'Connect a wallet'}>
        {wallet ? (
          <>
            <i aria-hidden="true" /> {short(wallet.address)}
          </>
        ) : (
          'Connect'
        )}
      </button>
      {open && (wallet ? <AccountDialog onClose={() => setOpen(false)} /> : <ConnectDialog onClose={() => setOpen(false)} />)}
    </>
  );
}
