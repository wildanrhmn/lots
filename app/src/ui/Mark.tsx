export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="var(--cobalt)" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="var(--paper)" strokeWidth="6" />
      <circle cx="32" cy="32" r="5" fill="var(--ticket)" />
    </svg>
  );
}
