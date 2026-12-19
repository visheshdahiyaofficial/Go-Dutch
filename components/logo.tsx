/** Go Dutch mark: a receipt torn in two, in Dutch orange. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect width="32" height="32" rx="9" fill="var(--brand)" />
      <path d="M9 7.5h6.2v17l-1.55-1.3-1.55 1.3-1.55-1.3L9 24.5z" fill="#fff" />
      <path d="M17.6 7.5H23v17l-1.35-1.3-1.35 1.3-1.35-1.3-1.35 1.3z" fill="#fff" fillOpacity=".72" />
      <path d="M11 11.5h2.4M11 14.5h2.4M19.4 11.5h2M19.4 14.5h2" stroke="var(--brand)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
