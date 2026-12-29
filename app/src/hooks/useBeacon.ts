import { useEffect, useState } from 'react';
import { fetchRound, roundAt, timeOf, verifyRound, type Round } from '@lots/sdk';

export interface LiveRound extends Round {
  verified: boolean;
  /** Time the BLS check took in this browser, ms. */
  verifyMs: number;
  /** When the next round lands, unix ms. */
  nextAt: number;
}

/** Follows drand's quicknet round by round, checking each signature locally. */
export function useBeacon(): LiveRound | null {
  const [live, setLive] = useState<LiveRound | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const ctrl = new AbortController();

    const tick = async () => {
      const round = roundAt(Date.now() / 1000);
      try {
        const r = await fetchRound(round, { verify: false, signal: ctrl.signal });
        const t0 = performance.now();
        const verified = verifyRound(r);
        const verifyMs = performance.now() - t0;
        if (!stop) setLive({ ...r, verified, verifyMs, nextAt: timeOf(r.round + 1) * 1000 });
      } catch {
        // a relay hiccup: try again on the next round
      }
      if (!stop) timer = setTimeout(tick, Math.max(timeOf(round + 1) * 1000 - Date.now() + 400, 500));
    };
    tick();
    return () => {
      stop = true;
      ctrl.abort();
      clearTimeout(timer);
    };
  }, []);

  return live;
}
