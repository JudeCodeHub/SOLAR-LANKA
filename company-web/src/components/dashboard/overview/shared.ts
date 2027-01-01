/** Section titles: black, warming to orange at the end. */
export const heading = "w-fit bg-gradient-to-r from-gray-900 from-35% to-orange-600 bg-clip-text text-[1.375rem] font-semibold tracking-tight text-transparent";
export const focus = "focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none";
export const button = `inline-flex items-center rounded-full bg-[var(--brand-orange)] px-5 py-2.5 text-sm font-semibold text-gray-950 transition-transform hover:brightness-105 active:scale-[0.98] ${focus}`;
export const textLink = "text-sm font-semibold text-orange-700 hover:underline";
export const rule = "border-b border-[#eadfd3] last:border-0";
export const brand = { backgroundColor: "var(--brand-orange)" };

const ZONE = "Asia/Colombo";

export const nameOf = (name: string | null) => name ?? "Customer";

/** A date sent as YYYY-MM-DD, written out. */
export const dateText = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00+05:30`).toLocaleDateString("en-US", { timeZone: ZONE, ...options });

export const timeOf = (at: string) => new Date(at).toLocaleTimeString("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" });

export const dayOf = (at: string | number) => new Date(at).toLocaleDateString("en-CA", { timeZone: ZONE });

export const hourNow = (now: number) => Number(new Date(now).toLocaleTimeString("en-GB", { timeZone: ZONE }).slice(0, 2));

/** "Today", "Tomorrow", or the weekday and date. */
export function dayName(date: string, today: string) {
  const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return dateText(date, { weekday: "long", month: "short", day: "numeric" });
}

/** A short amount for tight places, such as 1.9M. */
export const compact = (amount: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(amount);
