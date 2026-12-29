import NumberFlow from '@number-flow/react';
import { useBeacon } from '../hooks/useBeacon';
import s from './LiveRound.module.css';

export function LiveRound() {
  const live = useBeacon();
  if (!live) return <div className={`${s.ticket} ${s.waiting}`}>Waiting for drand…</div>;
  const groups = live.randomness.match(/.{8}/g) ?? [];
  const left = Math.max(live.nextAt - Date.now(), 0);
  return (
    <div className={s.ticket} aria-live="polite">
      <div className={s.label}>drand round</div>
      <div className={s.round}>
        <NumberFlow value={live.round} format={{ useGrouping: true }} />
      </div>
      <div className={s.label}>its random number</div>
      <div className={s.hex} key={live.round}>
        {groups.map((g, i) => (
          <span key={i} style={{ animationDelay: `${i * 45}ms` }}>
            {g}
          </span>
        ))}
      </div>
      <div className={s.tear} />
      <div className={s.check}>
        <span className={`${s.stamp} ${live.verified ? '' : s.bad}`}>{live.verified ? '✓' : '!'}</span>
        <span>
          {live.verified ? 'Signature checked in your browser' : 'Signature failed the check'}
          <span className={s.muted}> · {live.verifyMs.toFixed(0)} ms</span>
        </span>
      </div>
      <div className={s.next}>
        next round
        <span className={s.bar}>
          <i key={live.round} style={{ animationDuration: `${left}ms` }} />
        </span>
      </div>
    </div>
  );
}
