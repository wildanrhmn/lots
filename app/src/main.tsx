import { Buffer } from 'buffer';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/bricolage-grotesque/index.css';
import '@fontsource-variable/figtree/index.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/unbounded/index.css';
import '@fontsource/martian-mono/400.css';
import '@fontsource/martian-mono/500.css';
import './index.css';
import { App } from './App';
import { WalletProvider } from './hooks/useWallet';

// The Stellar SDK expects Node's Buffer.
(globalThis as { Buffer?: typeof Buffer }).Buffer ??= Buffer;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <WalletProvider>
        <App />
      </WalletProvider>
    </BrowserRouter>
  </StrictMode>,
);
