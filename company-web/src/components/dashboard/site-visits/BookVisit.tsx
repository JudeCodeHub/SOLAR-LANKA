"use client";

import { Home, X } from "lucide-react";
import { useState } from "react";

import { ApiError } from "@/lib/api/client";
import type { InstallationListItem } from "@/lib/api/installations";
import { bookVisit, type Technician, type VisitPurpose } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { brand, field, primary, PURPOSES } from "./labels";
import { Picker } from "./Picker";
import { AttendeeFields, emptyWhen, slotOf, WhenFields } from "./Schedule";
import { StepWarning } from "./StepWarning";

export const purposeOptions = Object.entries(PURPOSES).map(([value, { label, Icon }]) => ({ value, label, Icon }));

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
  initial?: { installationId: string; purpose: VisitPurpose };
  onBooked: (day: string) => void;
  onClose: () => void;
}) {
  const [installationId, setInstallationId] = useState(initial?.installationId ?? "");
  const [purpose, setPurpose] = useState<VisitPurpose>(initial?.purpose ?? "survey");
  const [when, setWhen] = useState(emptyWhen);
  const [lead, setLead] = useState("");
  const [helpers, setHelpers] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slot = slotOf(when);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      await bookVisit(companyId, installationId, { ...slot, purpose, technicianId: lead, helperIds: helpers.filter((id) => id !== lead), note: note.trim() || null }, getAuthToken());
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
        label="Installation"
        heading="Installations"
        selected={installationId ? [installationId] : []}
        onChange={([id]) => setInstallationId(id)}
        options={installations.map((job) => ({ value: job.id, label: job.customerName ?? "Customer", detail: job.district ?? undefined, Icon: Home }))}
      />
      <Picker label="Purpose" heading="Purpose" options={purposeOptions} selected={[purpose]} onChange={([value]) => setPurpose(value as VisitPurpose)} />
      <StepWarning job={installations.find((job) => job.id === installationId)} purpose={purpose} />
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
      <button type="submit" disabled={busy || !installationId || !slot || !lead} className={primary} style={brand}>
        {busy ? "Booking…" : "Confirm booking"}
      </button>
    </form>
  );
}
