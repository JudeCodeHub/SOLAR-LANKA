import {
  ARC_PATH,
  BRAND_ORANGE,
  BRAND_TICK,
  CENTRE,
  DETAILED,
  DETAIL_MIN_SIZE,
  MARK_SIZE,
  RAYS,
  SMALL,
  TICKS,
} from "@/lib/brand/logo";

/** The dial-and-sun mark; ticks and rays appear only from 32 px up, so it stays clear at 16 px. */
export function LogoMark({
  size = 32,
  className,
  title,
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <svg
      viewBox={`0 0 ${MARK_SIZE} ${MARK_SIZE}`}
      width={size}
      height={size}
      className={className}
      {...(title
        ? { role: "img", "aria-label": title }
        : { "aria-hidden": true })}
    >
      <path
        d={ARC_PATH}
        fill="none"
        stroke={BRAND_ORANGE}
        strokeWidth={detailed ? DETAILED.arcStroke : SMALL.arcStroke}
        strokeLinecap="round"
      />
      {detailed ? (
        <>
          {TICKS.map((tick) => (
            <line
              key={`${tick.x1}-${tick.y1}`}
              {...tick}
              stroke={BRAND_TICK}
              strokeWidth={DETAILED.tickStroke}
              strokeLinecap="round"
            />
          ))}
          {RAYS.map((ray) => (
            <line
              key={`${ray.x1}-${ray.y1}`}
              {...ray}
              stroke={BRAND_ORANGE}
              strokeWidth={DETAILED.rayStroke}
              strokeLinecap="round"
            />
          ))}
        </>
      ) : null}
      <circle
        cx={CENTRE}
        cy={CENTRE}
        r={detailed ? DETAILED.sunRadius : SMALL.sunRadius}
        fill={BRAND_ORANGE}
      />
    </svg>
  );
}

/** The mark beside the "Solar Lanka" wordmark, set in Figtree; the label takes the surrounding text colour, so it works on any background. */
export function Logo({
  height = 32,
  className,
}: {
  height?: number;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <LogoMark size={height} />
      <span
        className="font-bold tracking-tight"
        style={{
          fontFamily: "var(--font-figtree)",
          fontSize: height * 0.56,
          lineHeight: 1,
        }}
      >
        Solar Lanka
      </span>
    </span>
  );
}
