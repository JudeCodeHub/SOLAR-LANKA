import Link from "next/link";

import type { Overview } from "@/lib/api/overview";

import { button, dateText, dayName, hourNow } from "./shared";

/** The day in one line: the next visit and how much is waiting. */
function summary(data: Overview, items: number) {
  const today = data.upcoming.filter((visit) => visit.date === data.date).length;
  const next = data.upcoming[0];
  const visits = today ? `${today} ${today === 1 ? "visit" : "visits"} today` : next ? `Next visit: ${dayName(next.date, data.date)}` : "No visits booked";
  return `${visits} · ${items ? `${items} ${items === 1 ? "item needs" : "items need"} attention` : "Nothing outstanding"}`;
}

export function Banner({ data, items, now }: { data: Overview; items: number; now: number }) {
  const hour = hourNow(now);
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <header className="relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(100deg,#1c120c,#3a1d0c)] px-6 py-8 text-white sm:px-10 sm:py-10">
      {/* The same rising sun as the public site, here as plain rings. */}
      <svg aria-hidden viewBox="0 0 340 200" className="pointer-events-none absolute right-0 bottom-0 h-full max-w-[60%] motion-safe:animate-[overview-sunrise_900ms_cubic-bezier(0.16,1,0.3,1)_both]" preserveAspectRatio="xMaxYMax meet">
        <circle cx="210" cy="200" r="190" fill="#FF6A1A" opacity="0.14" />
        <circle cx="210" cy="200" r="135" fill="#FF6A1A" opacity="0.34" />
        <circle cx="210" cy="200" r="82" fill="#FFB347" />
      </svg>
      <div className="relative max-w-2xl">
        <p className="text-sm text-orange-100/80">{dateText(data.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {greeting}
        </h1>
        <p className="mt-3 text-base text-orange-50">{summary(data, items)}</p>
        <Link href="/dashboard/site-visits" className={`mt-6 ${button}`}>
          View site visits
        </Link>
      </div>
    </header>
  );
}
