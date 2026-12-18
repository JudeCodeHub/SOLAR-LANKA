import type { CSSProperties } from "react";

export function CornerRibbon({
  className,
  gradientId,
  style,
}: {
  className?: string;
  gradientId: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 320 320"
      fill="none"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <defs>
        <linearGradient id={gradientId} x1="130" y1="0" x2="310" y2="320">
          <stop offset="0%" stopColor="var(--brand-orange)" stopOpacity="0.5" />
          <stop offset="100%" stopColor="var(--brand-orange)" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <path
        d="M90 -30C90 20 105 75 165 75C225 75 225 165 165 165C105 165 105 75 165 75C225 75 260 150 310 320"
        stroke={`url(#${gradientId})`}
        strokeWidth="18"
        strokeLinecap="round"
      />
    </svg>
  );
}
