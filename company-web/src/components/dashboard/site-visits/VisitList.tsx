"use client";

import type { CalendarVisit, Technician } from "@/lib/api/site-visits";

import { PURPOSES } from "./labels";
import { dayKey, instant, timeOf } from "./time";

export type ListTab = "requests" | "booked";

const TABS: { value: ListTab; label: string }[] = [
  { value: "requests", label: "New requests" },
  { value: "booked", label: "Booked" },
];

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(instant(day, "12:00")).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", ...options });

/** A visit read by its day first. */
function Row({ visit, technicians, onSelect }: { visit: CalendarVisit; technicians: Technician[]; onSelect: (id: string) => void }) {
  const slot = visit.confirmedStartsAt
    ? { startsAt: visit.confirmedStartsAt, endsAt: visit.confirmedEndsAt! }
    : visit.slots[0];
  const day = slot ? dayKey(slot.startsAt) : null;
  const lead = technicians.find((person) => person.userId === visit.technicianId);
  const leadName = lead ? (lead.name ?? lead.email ?? "Technician") : null;

  return (
    <li>
      <button type="button" onClick={() => onSelect(visit.id)} className="flex w-full items-center gap-3 rounded-lg px-1.5 py-2.5 text-left hover:bg-orange-50/60 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none">
        <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-orange-50 py-1 text-orange-800">
          <span className="text-[10px] font-semibold tracking-wider uppercase">{day ? part(day, { weekday: "short" }) : "—"}</span>
          <span className="text-lg leading-6 font-semibold tabular-nums">{day ? part(day, { day: "numeric" }) : ""}</span>
          <span className="text-[10px]">{day ? part(day, { month: "short" }) : ""}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-900">{visit.customerName ?? "Customer"}</span>
          {slot && (
            <span className="block text-xs text-gray-700 tabular-nums">
              {timeOf(slot.startsAt)} to {timeOf(slot.endsAt)}
            </span>
          )}
          <span className="block truncate text-xs text-gray-500">{[PURPOSES[visit.purpose].label, visit.district].filter(Boolean).join(" · ")}</span>
        </span>
        {leadName && (
          <span title={leadName} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-800">
            <span aria-hidden>{leadName.charAt(0).toUpperCase()}</span>
            <span className="sr-only">Lead technician: {leadName}</span>
          </span>
        )}
      </button>
    </li>
  );
}

export function VisitList({
  visits,
  technicians,
  now,
  tab,
  onTab,
  onSelect,
}: {
  visits: CalendarVisit[];
  technicians: Technician[];
  now: number;
  tab: ListTab;
  onTab: (tab: ListTab) => void;
  onSelect: (id: string) => void;
}) {
  const booked = visits
    .filter((visit) => visit.status === "confirmed")
    .sort((a, b) => Date.parse(a.confirmedStartsAt!) - Date.parse(b.confirmedStartsAt!));
  const over = (visit: CalendarVisit) => Date.parse(visit.confirmedEndsAt!) < now;

  /** The first group of a tab needs no title; the second appears only when it holds something. */
  const groups =
    tab === "requests"
      ? [
          { title: null, empty: "No new requests", items: visits.filter((visit) => visit.status === "requested") },
          { title: "Awaiting customer", empty: null, items: visits.filter((visit) => visit.status === "alternatives_offered") },
        ]
      : [
          { title: null, empty: "No booked visits", items: booked.filter((visit) => !over(visit)) },
          { title: "Outcome due", empty: null, items: booked.filter(over) },
        ];

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => onTab(value)}
            className={`rounded-md px-2 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none ${tab === value ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {groups.map(
        ({ title, empty, items }) =>
          (empty || items.length > 0) && (
            <section key={title ?? "main"}>
              {title && <h2 className="pt-2 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">{title}</h2>}
              {items.length === 0 ? (
                <p className="py-8 text-center text-sm text-gray-500">{empty}</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {items.map((visit) => (
                    <Row key={visit.id} visit={visit} technicians={technicians} onSelect={onSelect} />
                  ))}
                </ul>
              )}
            </section>
          ),
      )}
    </div>
  );
}
