/** The Growth99 mark: a robot on the accent square, whose colour follows the skin (--g99-logo). */
export function Growth99Logo({ size = 38 }: { size?: number }) {
  return (
    <svg role="img" aria-label="Growth99 bots" width={size} height={size} viewBox="0 0 40 40">
      <rect width="40" height="40" rx="12" style={{ fill: "var(--g99-logo, #7AA2FF)" }} />
      <path d="M20 12.5V9" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="20" cy="8" r="2.2" fill="#FFFFFF" />
      <rect x="9" y="12.5" width="22" height="18" rx="7" fill="#FFFFFF" />
      <circle cx="16" cy="21.5" r="2.4" fill="#0A1230" />
      <circle cx="24" cy="21.5" r="2.4" fill="#0A1230" />
    </svg>
  );
}
