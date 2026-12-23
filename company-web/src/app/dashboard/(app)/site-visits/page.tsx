"use client";

import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { SiteVisitStatusBadge } from "@/components/dashboard/SiteVisitStatusBadge";
import { ApiError } from "@/lib/api/client";
import {
  cancelSiteVisit,
  confirmSiteVisit,
  listCompanySiteVisits,
  listCompanyTechnicians,
  proposeSiteVisitAlternatives,
  type SiteVisitListItem,
  type SlotInput,
  type Technician,
} from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

/** Sri Lanka is the only market today and does not observe DST, so this fixed offset is safe. */
const DEFAULT_TZ_OFFSET = "+05:30";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function technicianLabel(technician: Technician) {
  return technician.name ?? technician.email ?? technician.userId.slice(0, 8);
}

/** Interprets a <input type="datetime-local"> value as wall-clock time in the visit's own timezone. */
function localToIso(value: string, timezone: string): string {
  const offset = timezone === "Asia/Colombo" ? DEFAULT_TZ_OFFSET : "Z";
  return offset === "Z" ? new Date(value).toISOString() : `${value}:00${offset}`;
}

function ProposeForm({
  timezone,
  technicians,
  onSubmit,
  onCancel,
}: {
  timezone: string;
  technicians: Technician[];
  onSubmit: (slots: SlotInput[], technicianId: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [times, setTimes] = useState<string[]>([""]);
  const [technicianId, setTechnicianId] = useState(technicians[0]?.userId ?? "");
  const [duration, setDuration] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    const filled = times.filter((t) => t.trim());
    if (filled.length === 0) {
      setError("Add at least one proposed time.");
      return;
    }
    if (!technicianId) {
      setError("Choose a technician.");
      return;
    }
    const slots: SlotInput[] = filled.map((value) => {
      const startsAt = localToIso(value, timezone);
      const endsAt = new Date(new Date(startsAt).getTime() + duration * 3600_000).toISOString();
      return { startsAt, endsAt };
    });
    setSubmitting(true);
    try {
      await onSubmit(slots, technicianId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not propose those times.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <p className="text-xs text-gray-500">Times are in {timezone}. Up to 3 options.</p>
      {times.map((value, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            type="datetime-local"
            value={value}
            onChange={(e) => {
              const next = [...times];
              next[index] = e.target.value;
              setTimes(next);
            }}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
          />
          {times.length > 1 && (
            <button
              type="button"
              onClick={() => setTimes(times.filter((_, i) => i !== index))}
              className="text-xs text-gray-400 hover:text-red-500"
            >
              Remove
            </button>
          )}
        </div>
      ))}
      {times.length < 3 && (
        <button
          type="button"
          onClick={() => setTimes([...times, ""])}
          className="self-start text-xs font-medium"
          style={{ color: "var(--brand-orange)" }}
        >
          + Add another time
        </button>
      )}
      <div className="flex items-center gap-2">
        <label className="text-xs text-gray-600">Duration (hours)</label>
        <input
          type="number"
          min={1}
          max={8}
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value) || 2)}
          className="w-16 rounded-lg border border-gray-300 px-2 py-1 text-sm"
        />
      </div>
      <select
        value={technicianId}
        onChange={(e) => setTechnicianId(e.target.value)}
        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
      >
        <option value="" disabled>
          Choose a technician
        </option>
        {technicians.map((t) => (
          <option key={t.userId} value={t.userId}>
            {technicianLabel(t)}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: "var(--brand-orange)" }}
        >
          {submitting ? "Sending..." : "Send proposal"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm text-gray-500">
          Cancel
        </button>
      </div>
    </div>
  );
}

function VisitCard({
  companyId,
  visit,
  technicians,
  onChanged,
}: {
  companyId: string;
  visit: SiteVisitListItem;
  technicians: Technician[];
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<"idle" | "confirm" | "propose">("idle");
  const [slotId, setSlotId] = useState("");
  const [technicianId, setTechnicianId] = useState(technicians[0]?.userId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preferredSlots = visit.slots.filter((s) => s.kind === "preferred");
  const proposedSlots = visit.slots.filter((s) => s.kind === "proposed");

  async function handleConfirm() {
    setError(null);
    if (!slotId || !technicianId) {
      setError("Pick a time and a technician.");
      return;
    }
    setBusy(true);
    try {
      await confirmSiteVisit(
        companyId,
        visit.installationId,
        visit.id,
        { slotId, technicianId },
        getAuthToken(),
      );
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not confirm this visit.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    try {
      await cancelSiteVisit(companyId, visit.installationId, visit.id, { reason: null }, getAuthToken());
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel this visit.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-white bg-white/90 p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-gray-900">{visit.district ?? "Unknown district"}</p>
          <p className="mt-1 text-xs text-gray-500">Requested {formatDateTime(visit.createdAt)}</p>
          {visit.note && <p className="mt-2 text-sm text-gray-600">&ldquo;{visit.note}&rdquo;</p>}
        </div>
        <SiteVisitStatusBadge status={visit.status} />
      </div>

      {visit.status === "confirmed" && visit.confirmedStartsAt && (
        <p className="mt-3 text-sm font-medium text-gray-800">
          Confirmed for {formatDateTime(visit.confirmedStartsAt)}
        </p>
      )}

      {visit.status === "requested" && mode === "idle" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode("confirm")}
            className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            Confirm a time
          </button>
          <button type="button" onClick={() => setMode("propose")} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
            Propose other times
          </button>
          <button type="button" onClick={handleCancel} disabled={busy} className="rounded-lg px-3 py-1.5 text-sm text-gray-500">
            Cancel
          </button>
        </div>
      )}

      {visit.status === "requested" && mode === "confirm" && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <p className="text-xs font-medium text-gray-600">Customer&rsquo;s preferred times</p>
          {preferredSlots.map((slot) => (
            <label key={slot.id} className="flex items-center gap-2 text-sm">
              <input type="radio" name={`slot-${visit.id}`} checked={slotId === slot.id} onChange={() => setSlotId(slot.id)} />
              {formatDateTime(slot.startsAt)} &ndash; {formatDateTime(slot.endsAt)}
            </label>
          ))}
          <select
            value={technicianId}
            onChange={(e) => setTechnicianId(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="" disabled>
              Choose a technician
            </option>
            {technicians.map((t) => (
              <option key={t.userId} value={t.userId}>
                {technicianLabel(t)}
              </option>
            ))}
          </select>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirm}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              {busy ? "Confirming..." : "Confirm visit"}
            </button>
            <button type="button" onClick={() => setMode("idle")} className="rounded-lg px-3 py-1.5 text-sm text-gray-500">
              Back
            </button>
          </div>
        </div>
      )}

      {visit.status === "requested" && mode === "propose" && (
        <ProposeForm
          timezone={visit.timezone}
          technicians={technicians}
          onCancel={() => setMode("idle")}
          onSubmit={async (slots, techId) => {
            await proposeSiteVisitAlternatives(
              companyId,
              visit.installationId,
              visit.id,
              { slots, technicianId: techId },
              getAuthToken(),
            );
            onChanged();
          }}
        />
      )}

      {visit.status === "alternatives_offered" && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-xs font-medium text-gray-600">Waiting for the customer to pick one of:</p>
          {proposedSlots.map((slot) => (
            <p key={slot.id} className="text-sm text-gray-700">
              {formatDateTime(slot.startsAt)} &ndash; {formatDateTime(slot.endsAt)}
            </p>
          ))}
          <button type="button" onClick={handleCancel} disabled={busy} className="mt-1 self-start rounded-lg px-3 py-1.5 text-sm text-gray-500">
            Cancel visit
          </button>
        </div>
      )}

      {visit.status === "confirmed" && (
        <button type="button" onClick={handleCancel} disabled={busy} className="mt-3 rounded-lg px-3 py-1.5 text-sm text-gray-500">
          Cancel visit
        </button>
      )}
    </div>
  );
}

export default function SiteVisitsPage() {
  const { company } = useDashboard();
  const [items, setItems] = useState<SiteVisitListItem[] | null>(null);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const [page, techs] = await Promise.all([
          listCompanySiteVisits(company!.id, getAuthToken(), { limit: 50 }),
          listCompanyTechnicians(company!.id, getAuthToken()),
        ]);
        if (!cancelled) {
          setItems(page.items);
          setTechnicians(techs);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load site visits.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
        >
          <CalendarClock className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
        </div>
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No site visits yet</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">
            Once a customer accepts an offer and requests a visit, it will show up here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Site visits</h1>
      <div className="flex flex-col gap-3">
        {items.map((visit) => (
          <VisitCard
            key={visit.id}
            companyId={company.id}
            visit={visit}
            technicians={technicians}
            onChanged={() => setReloadKey((k) => k + 1)}
          />
        ))}
      </div>
    </div>
  );
}
