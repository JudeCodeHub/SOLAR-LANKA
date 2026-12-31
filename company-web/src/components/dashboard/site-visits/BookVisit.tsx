"use client";

import { Home, X } from "lucide-react";
import { useState } from "react";

import { ApiError } from "@/lib/api/client";
import { MILESTONE_LABELS, type InstallationListItem } from "@/lib/api/installations";
import { bookVisit, type Technician } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { brand, field, primary, STEP_PURPOSE } from "./labels";
import { Picker } from "./Picker";
import { AttendeeFields, emptyWhen, IncludeInstallation, slotOf, WhenFields } from "./Schedule";

export function BookVisit({
  companyId,
  installations,
  technicians,
  initial,
  onBooked,
  onClose,
}: {
  companyId: string;
  installations: InstallationListItem[];
  technicians: Technician[];
  initial?: { installationId: string };
  onBooked: (day: string) => void;
  onClose: () => void;
}) {
  const [installationId, setInstallationId] = useState(initial?.installationId ?? "");
  const [when, setWhen] = useState(emptyWhen);
  const [lead, setLead] = useState("");
  const [helpers, setHelpers] = useState<string[]>([]);
  const [combined, setCombined] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slot = slotOf(when);

  /** The step decides the kind of visit; a finished job takes a service visit. */
  const job = installations.find((item) => item.id === installationId);
  const delivery = job?.currentKind === "equipment_delivery";
  const visitFor = !job ? null : job.currentKind ? MILESTONE_LABELS[job.currentKind] : "Service";
  const blocked = job?.currentKind && !STEP_PURPOSE[job.currentKind] ? "No visit is required for this step" : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      await bookVisit(companyId, installationId, { ...slot, technicianId: lead, helperIds: helpers.filter((id) => id !== lead), includesInstallation: delivery && combined, note: note.trim() || null }, getAuthToken());
      onBooked(when.day);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not book this visit.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col justify-between gap-2 lg:min-h-full">
      <div className="flex items-center">
        <h2 className="mr-auto text-base font-semibold text-gray-900">Book visit</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <Picker
        label="Customer"
        heading="Installations"
        selected={installationId ? [installationId] : []}
        onChange={([id]) => setInstallationId(id)}
        options={installations.filter((item) => item.status !== "cancelled").map((item) => ({ value: item.id, label: item.customerName ?? "Customer", detail: item.district ?? undefined, Icon: Home }))}
      />
      {visitFor && (
        <p className="flex items-baseline justify-between gap-2 text-sm">
          <span className="text-xs text-gray-500">Visit for</span>
          <span className="font-semibold text-gray-900">{visitFor}</span>
        </p>
      )}
      {blocked && (
        <p role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {blocked}
        </p>
      )}
      {delivery && <IncludeInstallation checked={combined} onChange={setCombined} />}
      <WhenFields value={when} onChange={setWhen} />
      <AttendeeFields companyId={companyId} technicians={technicians} slot={slot} lead={lead} helpers={helpers} onLead={setLead} onHelpers={setHelpers} />
      <label className="text-xs text-gray-500">
        Note (optional)
        <textarea rows={1} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} resize-none`} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !job || !!blocked || !slot || !lead} className={primary} style={brand}>
        {busy ? "Booking…" : "Confirm booking"}
      </button>
    </form>
  );
}
