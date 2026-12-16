/** The Solar Lanka mark and wordmark geometry, ported from the archived `old/` frontend's `src/lib/brand/logo.ts`. */

export const MARK_SIZE = 64;
export const CENTRE = 32;

/** Below this rendered size the ticks and rays are dropped so the mark stays clear. */
export const DETAIL_MIN_SIZE = 32;

const polar = (radius: number, degrees: number) => {
  const radians = (degrees * Math.PI) / 180;
  return {
    x: Number((CENTRE + radius * Math.cos(radians)).toFixed(2)),
    y: Number((CENTRE + radius * Math.sin(radians)).toFixed(2)),
  };
};

/** A 270 degree arc, open at the bottom, like the sweep of a meter dial. */
export const ARC_RADIUS = 27;
const arcStart = polar(ARC_RADIUS, 135);
const arcEnd = polar(ARC_RADIUS, 45);
export const ARC_PATH = `M${arcStart.x} ${arcStart.y}A${ARC_RADIUS} ${ARC_RADIUS} 0 1 1 ${arcEnd.x} ${arcEnd.y}`;

type Line = { x1: number; y1: number; x2: number; y2: number };
const line = (inner: number, outer: number, degrees: number): Line => {
  const a = polar(inner, degrees);
  const b = polar(outer, degrees);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
};

/** Eleven tick marks inside the arc. */
export const TICKS: Line[] = Array.from({ length: 11 }, (_, index) =>
  line(19.5, 22.5, 135 + index * 27),
);

/** Eight sun rays around the centre disc. */
export const RAYS: Line[] = Array.from({ length: 8 }, (_, index) =>
  line(11.5, 14.5, index * 45),
);

export const SUN_RADIUS = 7.5;
/** The sun disc and arc are heavier in the small version. */
export const SMALL = { arcStroke: 7, sunRadius: 10 };
export const DETAILED = {
  arcStroke: 5,
  sunRadius: SUN_RADIUS,
  tickStroke: 1.6,
  rayStroke: 2.2,
};

export const BRAND_ORANGE = "#FF6A1A";
export const BRAND_TICK = "#4B4036";
