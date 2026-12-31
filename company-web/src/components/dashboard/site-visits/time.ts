/** Visits are arranged in Sri Lanka time, which has no daylight saving. */
const OFFSET = "+05:30";
const zone = { timeZone: "Asia/Colombo" } as const;

export const FIRST_HOUR = 8;
export const LAST_HOUR = 18;

/** The Sri Lankan date of a moment, as YYYY-MM-DD. */
export const dayKey = (value: string | number | Date) => new Date(value).toLocaleDateString("en-CA", zone);

export const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);

export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

export const instant = (day: string, time: string) => `${day}T${time}:00${OFFSET}`;

export const timeOf = (value: string) => new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...zone });

export const minutesOf = (value: string) => {
  const [hours, minutes] = timeOf(value).split(":").map(Number);
  return hours * 60 + minutes;
};

export const dayLabel = (value: string) => new Date(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...zone });

export const slotLabel = (startsAt: string, endsAt: string) => `${dayLabel(startsAt)}, ${timeOf(startsAt)} to ${timeOf(endsAt)}`;
