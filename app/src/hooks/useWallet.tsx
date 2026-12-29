import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { connectExtension, createDemo, forgetDemo, loadDemo, type Wallet } from '../lib/wallet';

interface WalletState {
  wallet: Wallet | null;
  connectDemo: () => Promise<void>;
  connectBrowser: () => Promise<void>;
  disconnect: () => void;
}

const Ctx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<Wallet | null>(() => loadDemo());
  const value = useMemo<WalletState>(
    () => ({
      wallet,
      connectDemo: async () => setWallet(await createDemo()),
      connectBrowser: async () => setWallet(await connectExtension()),
      disconnect: () => {
        if (wallet?.kind === 'demo') forgetDemo();
        setWallet(null);
      },
    }),
    [wallet],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useWallet(): WalletState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWallet outside WalletProvider');
  return v;
}
