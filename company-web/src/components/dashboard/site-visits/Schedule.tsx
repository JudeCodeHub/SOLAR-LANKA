"use client";

import { Clock, Timer, User } from "lucide-react";
import { useEffect, useState } from "react";

import { getBusyTechnicians, type SlotInput, type Technician } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { field } from "./labels";
import { Picker } from "./Picker";
import { dayKey, FIRST_HOUR, instant, LAST_HOUR, timeOf } from "./time";

const pad = (value: number) => String(value).padStart(2, "0");
/** Every half hour a visit may start. */
const STARTS = Array.from({ length: (LAST_HOUR - FIRST_HOUR) * 2 }, (_, i) => `${pad(FIRST_HOUR + Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`);
const LENGTHS = [
  { value: "60", label: "1 hour" },
  { value: "120", label: "2 hours" },
  { value: "180", label: "3 hours" },
  { value: "240", label: "4 hours" },
  { value: "480", label: "Full day" },
];

export type When = { day: string; time: string; minutes: string };

export const emptyWhen: When = { day: "", time: "", minutes: "120" };

export function whenOf(startsAt: string, endsAt: string): When {
  return { day: dayKey(startsAt), time: timeOf(startsAt), minutes: String((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000) };
}

/** The chosen start and end, or null until a date and time are both given. */
export function slotOf({ day, time, minutes }: When): SlotInput | null {
  if (!day || !time) return null;
  const startsAt = instant(day, time);
  const end = new Date(Date.parse(startsAt) + Number(minutes) * 60_000);
  return { startsAt, endsAt: end.toISOString() };
}

export function WhenFields({ value, onChange }: { value: When; onChange: (value: When) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="col-span-2 text-xs text-gray-500">
        Date
        <input type="date" required min={dayKey(new Date())} value={value.day} onChange={(e) => onChange({ ...value, day: e.target.value })} className={field} />
      </label>
      <Picker label="Start time" heading="Start time" selected={value.time ? [value.time] : []} onChange={([time]) => onChange({ ...value, time })} options={STARTS.map((time) => ({ value: time, label: time, Icon: Clock }))} />
      <Picker label="Duration" heading="Duration" selected={[value.minutes]} onChange={([minutes]) => onChange({ ...value, minutes })} options={LENGTHS.map((length) => ({ ...length, Icon: Timer }))} />
    </div>
  );
}

export function IncludeInstallation({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-800">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-orange-500" />
      Include installation work
    </label>
  );
}

/** The lead and helpers, with anyone already booked at that time marked and unavailable. */
export function AttendeeFields({
  companyId,
  technicians,
  slot,
  excludeVisitId,
  lead,
  helpers,
  onLead,
  onHelpers,
}: {
  companyId: string;
  technicians: Technician[];
  slot: SlotInput | null;
  excludeVisitId?: string;
  lead: string;
  helpers?: string[];
  onLead: (id: string) => void;
  onHelpers?: (ids: string[]) => void;
}) {
  const [busy, setBusy] = useState<{ key: string; ids: string[]; away: string[] }>({ key: "", ids: [], away: [] });
  const startsAt = slot?.startsAt;
  const endsAt = slot?.endsAt;
  const key = `${startsAt} ${endsAt}`;

  useEffect(() => {
    if (!startsAt || !endsAt) return;
    let cancelled = false;
    getBusyTechnicians(companyId, { startsAt, endsAt }, excludeVisitId, getAuthToken())
      .then((result) => {
        if (!cancelled) setBusy({ key: `${startsAt} ${endsAt}`, ids: result.busy, away: result.onLeave });
      })
      // The server refuses a double booking in any case.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [companyId, startsAt, endsAt, excludeVisitId]);

  const options = technicians.map((person) => {
    const away = busy.key === key && busy.away.includes(person.userId);
    const taken = away || (busy.key === key && busy.ids.includes(person.userId));
    return {
      value: person.userId,
      label: person.name ?? person.email ?? "Technician",
      detail: !startsAt || busy.key !== key ? undefined : away ? "On leave" : taken ? "Busy" : "Free",
      disabled: taken,
      Icon: User,
    };
  });

  // Someone chosen before the time was set may turn out to be booked then.
  const clashing = options.filter((option) => option.disabled && (option.value === lead || helpers?.includes(option.value)));

  return (
    <>
      <Picker label="Lead technician" heading="Technicians" options={options} selected={lead ? [lead] : []} onChange={([id]) => onLead(id)} />
      {onHelpers && (
        <Picker label="Helpers" heading="Technicians" multiple placeholder="None" options={options.filter((option) => option.value !== lead)} selected={(helpers ?? []).filter((id) => id !== lead)} onChange={onHelpers} />
      )}
      {clashing.length > 0 && (
        <p role="alert" className="text-xs text-red-600">
          {clashing.map((option) => option.label).join(", ")}: not available at this time
        </p>
      )}
    </>
  );
}
