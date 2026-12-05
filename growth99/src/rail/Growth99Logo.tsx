/** The Growth99 mark: a robot on the accent square, its colours following the skin (--g99-logo-*). */
export function Growth99Logo({ size = 34 }: { size?: number }) {
  return (
    <svg role="img" aria-label="Growth99 bots" width={size} height={size} viewBox="0 0 40 40" className="g99-logo">
      <rect width="40" height="40" rx="11" style={{ fill: "var(--g99-logo-tile, #3FB8AA)" }} />
      <path d="M20 12.5V9" strokeWidth="2.4" strokeLinecap="round" style={{ stroke: "var(--g99-logo-head, #04201D)" }} />
      <circle cx="20" cy="8" r="2.2" style={{ fill: "var(--g99-logo-head, #04201D)" }} />
      <rect x="9" y="12.5" width="22" height="18" rx="7" style={{ fill: "var(--g99-logo-head, #04201D)" }} />
      <circle cx="16" cy="21.5" r="2.4" style={{ fill: "var(--g99-logo-eye, #3FB8AA)" }} />
      <circle cx="24" cy="21.5" r="2.4" style={{ fill: "var(--g99-logo-eye, #3FB8AA)" }} />
    </svg>
  );
}
