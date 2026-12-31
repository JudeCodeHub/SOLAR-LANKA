"use client";

import type { CalendarVisit, Technician } from "@/lib/api/site-visits";

import { ATTENTION, visitLabel } from "./labels";
import { dayKey, instant, timeOf } from "./time";

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(instant(day, "12:00")).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", ...options });

/** A visit read by its day first. */
function Row({ visit, technicians, onSelect }: { visit: CalendarVisit; technicians: Technician[]; onSelect: (id: string) => void }) {
  const slot = visit.confirmedStartsAt ? { startsAt: visit.confirmedStartsAt, endsAt: visit.confirmedEndsAt! } : null;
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
          <span className="block truncate text-xs text-gray-500">{[visitLabel(visit), visit.district].filter(Boolean).join(" · ")}</span>
          {visit.attention[0] && <span className="block truncate text-xs font-semibold text-red-600">{ATTENTION[visit.attention[0]]}</span>}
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

export function VisitList({ visits, technicians, onSelect }: { visits: CalendarVisit[]; technicians: Technician[]; onSelect: (id: string) => void }) {
  const byTime = (a: CalendarVisit, b: CalendarVisit) => Date.parse(a.confirmedStartsAt!) - Date.parse(b.confirmedStartsAt!);
  const flagged = visits.filter((visit) => visit.attention.length > 0).sort(byTime);
  const booked = visits.filter((visit) => visit.status === "confirmed" && !visit.attention.length).sort(byTime);
  const rows = (items: CalendarVisit[], divide: string) => (
    <ul className={`divide-y ${divide}`}>
      {items.map((visit) => (
        <Row key={visit.id} visit={visit} technicians={technicians} onSelect={onSelect} />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-3">
      {flagged.length > 0 && (
        <section className="rounded-lg border border-red-200 bg-red-50/40 px-1.5 pt-2">
          <h2 className="px-1.5 text-xs font-semibold text-red-700">Needs attention</h2>
          {rows(flagged, "divide-red-100")}
        </section>
      )}
      <section>
        <h2 className="text-sm font-semibold text-gray-900">Booked</h2>
        {booked.length === 0 ? <p className="py-8 text-center text-sm text-gray-500">No booked visits</p> : rows(booked, "divide-gray-100")}
      </section>
    </div>
  );
}
