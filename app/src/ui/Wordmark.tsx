import s from './Wordmark.module.css';

/** "lots" with the drawn ball as its "o". */
export function Wordmark({ ball = 'var(--yellow)', core = 'var(--white)', className = '' }: { ball?: string; core?: string; className?: string }) {
  return (
    <span className={`${s.word} ${className}`} aria-label="Lots">
      <span aria-hidden="true">l</span>
      <svg className={s.ball} viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="10" fill={ball} />
        <circle cx="9" cy="9" r="4.4" fill={core} />
      </svg>
      <span aria-hidden="true">ts</span>
    </span>
  );
}
