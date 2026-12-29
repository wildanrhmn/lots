import { useCallback, useEffect, useState } from 'react';
import { reader, unwrap, type Draw, type Entrant } from '../lib/lots';

const PAGE = 200;

export interface DrawState {
  draw: Draw;
  entrants: Entrant[];
  winners: number[];
  unpaid: string[];
}

async function load(id: bigint): Promise<DrawState> {
  const draw = unwrap((await reader.get({ id })).result);
  const entrants: Entrant[] = [];
  for (let start = 0; start < draw.entrants; start += PAGE) {
    entrants.push(...unwrap((await reader.entrants({ id, start, limit: PAGE })).result));
  }
  const [winners, unpaid] = await Promise.all([reader.winners({ id }), reader.unpaid({ id })]);
  return { draw, entrants, winners: [...winners.result], unpaid: [...unpaid.result] };
}

/** Reads a draw and keeps it fresh while it can still change. */
export function useDraw(id: bigint) {
  const [state, setState] = useState<DrawState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setState(await load(id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const open = state?.draw.status.tag === 'Open';
  useEffect(() => {
    if (!open) return;
    const t = setInterval(refresh, 6000);
    return () => clearInterval(t);
  }, [open, refresh]);

  return { state, error, refresh };
}
