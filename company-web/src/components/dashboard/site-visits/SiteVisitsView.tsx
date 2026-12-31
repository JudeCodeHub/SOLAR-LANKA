"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { listInstallations, type InstallationListItem } from "@/lib/api/installations";
import { getCalendar, listCompanyTechnicians, type CalendarVisit, type Technician, type VisitPurpose } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { BookVisit } from "./BookVisit";
import { brand, primary, secondary } from "./labels";
import { addDays, dayKey, dayLabel, instant, mondayOf } from "./time";
import { VisitList, type ListTab } from "./VisitList";
import { VisitPanel } from "./VisitPanel";
import { WeekCalendar } from "./WeekCalendar";

type Booking = { initial?: { installationId: string; purpose: VisitPurpose } };

export function SiteVisitsView() {
  const { company } = useDashboard();
  // The calendar starts from today's date, so it is created only in the browser, once the company is known.
  if (!company) return <p className="text-sm text-gray-500">Loading...</p>;
  return <Dispatch companyId={company.id} />;
}

function Dispatch({ companyId }: { companyId: string }) {
  const [monday, setMonday] = useState(() => mondayOf(dayKey(new Date())));
  const [visits, setVisits] = useState<CalendarVisit[] | null>(null);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [installations, setInstallations] = useState<InstallationListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slotId, setSlotId] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [tab, setTab] = useState<ListTab | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    Promise.all([listCompanyTechnicians(companyId, getAuthToken()), listInstallations(companyId, getAuthToken(), { limit: 100 })])
      .then(([people, page]) => {
        if (cancelled) return;
        setTechnicians(people);
        setInstallations(page.items);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load technicians and installations.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  useEffect(() => {
    let cancelled = false;
    getCalendar(companyId, instant(monday, "00:00"), instant(addDays(monday, 7), "00:00"), getAuthToken())
      .then((items) => {
        if (cancelled) return;
        setVisits(items);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load site visits.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, monday, reloadKey]);

  if (!visits) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const selected = visits.find((visit) => visit.id === selectedId) ?? null;
  const reload = () => setReloadKey((k) => k + 1);

  function select(id: string) {
    const visit = visits!.find((item) => item.id === id);
    setSelectedId(id);
    setBooking(null);
    setSlotId("");
    // Show the week of the visit, or the one the customer asked about.
    const first = visit?.confirmedStartsAt ?? (visit?.status === "requested" ? visit.slots.find((slot) => slot.kind === "preferred")?.startsAt : undefined);
    if (first) setMonday(mondayOf(dayKey(first)));
  }

  return (
    <div className="flex flex-col gap-4" data-page-no-scrollbar>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold text-gray-900">Site visits</h1>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setMonday(addDays(monday, -7))} aria-label="Previous week" className={secondary}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <p className="min-w-52 text-center text-sm font-semibold text-gray-900" aria-live="polite">
            {dayLabel(instant(monday, "12:00"))} to {dayLabel(instant(addDays(monday, 6), "12:00"))}
          </p>
          <button type="button" onClick={() => setMonday(addDays(monday, 7))} aria-label="Next week" className={secondary}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={() => setMonday(mondayOf(dayKey(new Date())))} className={secondary}>
            Today
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            setBooking({});
          }}
          className={`${primary} inline-flex items-center gap-1.5`}
          style={brand}
        >
          <Plus className="h-4 w-4" aria-hidden />
          Book visit
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className="max-h-[42rem] overflow-y-auto lg:h-[42rem] rounded-xl border border-gray-200 bg-white p-4 shadow-sm" data-no-scrollbar>
          {booking ? (
            <BookVisit
              companyId={companyId}
              installations={installations}
              technicians={technicians}
              initial={booking.initial}
              onClose={() => setBooking(null)}
              onBooked={(day) => {
                setBooking(null);
                setMonday(mondayOf(day));
                reload();
              }}
            />
          ) : selected ? (
            <VisitPanel
              // Each visit keeps its own half-filled forms.
              key={selected.id}
              companyId={companyId}
              visit={selected}
              job={installations.find((job) => job.id === selected.installationId)}
              technicians={technicians}
              slotId={slotId}
              onSlot={setSlotId}
              onBack={() => setSelectedId(null)}
              onChanged={reload}
              onFollowUp={() => {
                setSelectedId(null);
                setBooking({ initial: { installationId: selected.installationId, purpose: selected.purpose } });
              }}
            />
          ) : (
            <VisitList
              visits={visits}
              technicians={technicians}
              now={now}
              // Open on whatever needs an answer, until a tab is chosen.
              tab={tab ?? (visits.some((visit) => visit.status === "requested") ? "requests" : "booked")}
              onTab={setTab}
              onSelect={select}
            />
          )}
        </aside>

        <WeekCalendar monday={monday} visits={visits} selected={selected} slotId={slotId} onSelect={select} onSlot={setSlotId} />
      </div>
    </div>
  );
}
