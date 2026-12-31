import { dayKey, dayLabel, instant, timeOf } from "@/components/dashboard/site-visits/time";
import type { Technician } from "@/lib/api/team";

/** +94771234567 as it is dialled locally: 077 123 4567. */
export const localMobile = (mobile: string) => mobile.replace(/^\+94(\d{2})(\d{3})(\d{4})$/, "0$1 $2 $3");

export const leaveDay = (day: string) => dayLabel(instant(day, "12:00"));

/** What a technician is doing today. */
export function todayOf(person: Technician) {
  const today = dayKey(Date.now());
  const away = person.leave.find((leave) => leave.startsOn <= today && today <= leave.endsOn);
  if (away) return { text: `On leave until ${leaveDay(away.endsOn)}`, dot: "bg-amber-500" };
  const visits = person.visits.filter((visit) => dayKey(visit.startsAt) === today);
  if (visits.length === 0) return { text: "Available today", dot: "bg-green-500" };
  const [first, ...more] = visits;
  return {
    text: [`Visit at ${timeOf(first.startsAt)}`, first.district, more.length ? `+${more.length} more` : null].filter(Boolean).join(" · "),
    dot: "bg-orange-500",
  };
}
