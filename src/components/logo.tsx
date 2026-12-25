/** The app logo. Same drawing as src/app/icon.svg, so change both together. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <rect width="64" height="64" rx="14" fill="#0b6b4f" />
      <path
        d="M9 19a5 5 0 0 1 5-5h11.5a5 5 0 0 1 3.7 1.6L33 20h17a5 5 0 0 1 5 5v21a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5z"
        fill="#ffffff"
      />
      <path
        d="M27 28v15l12.5-7.5z"
        fill="#0b6b4f"
        stroke="#0b6b4f"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
