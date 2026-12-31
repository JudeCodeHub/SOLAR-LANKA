"use client";

import { ArrowLeft, CircleCheck, CircleSlash, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { SiteVisitStatusBadge } from "@/components/dashboard/SiteVisitStatusBadge";
import { ApiError } from "@/lib/api/client";
import type { InstallationListItem } from "@/lib/api/installations";
import { visitActions, type CalendarVisit, type Technician, type VisitOutcome, type VisitPurpose } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { purposeOptions } from "./BookVisit";
import { brand, field, OUTCOMES, primary, PURPOSES, secondary } from "./labels";
import { Picker } from "./Picker";
import { AttendeeFields, emptyWhen, slotOf, WhenFields, whenOf } from "./Schedule";
import { StepWarning } from "./StepWarning";
import { slotLabel } from "./time";
import { VisitHistory } from "./VisitHistory";

type Form = "none" | "propose" | "move" | "cancel" | "outcome";

const OUTCOME_ICONS = { completed: CircleCheck, customer_unavailable: CircleSlash, follow_up_needed: RotateCcw };

export function VisitPanel({
  companyId,
  visit,
  job,
  technicians,
  slotId,
  onSlot,
  onBack,
  onChanged,
  onFollowUp,
}: {
  companyId: string;
  visit: CalendarVisit;
  job: InstallationListItem | undefined;
  technicians: Technician[];
  /** The customer's time picked here or on the calendar. */
  slotId: string;
  onSlot: (id: string) => void;
  onBack: () => void;
  onChanged: () => void;
  onFollowUp: () => void;
}) {
  const [form, setForm] = useState<Form>("none");
  const [purpose, setPurpose] = useState<VisitPurpose>(visit.purpose);
  const [lead, setLead] = useState(visit.technicianId ?? "");
  const [helpers, setHelpers] = useState<string[]>(visit.helperIds);
  const [when, setWhen] = useState(visit.confirmedStartsAt ? whenOf(visit.confirmedStartsAt, visit.confirmedEndsAt!) : emptyWhen);
  const [others, setOthers] = useState([emptyWhen]);
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState<VisitOutcome>("completed");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [now] = useState(() => Date.now());

  const actions = visitActions(companyId, visit, getAuthToken);
  const preferred = visit.slots.filter((slot) => slot.kind === "preferred");
  const proposed = visit.slots.filter((slot) => slot.kind === "proposed");
  const chosen = preferred.find((slot) => slot.id === slotId) ?? null;
  const moveSlot = slotOf(when);
  const offers = others.map(slotOf).filter((slot) => slot !== null);
  const started = !!visit.confirmedStartsAt && Date.parse(visit.confirmedStartsAt) <= now;
  const nameOf = (id: string) => technicians.find((person) => person.userId === id)?.name ?? "Former technician";

  async function run(job: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await job();
      setForm("none");
      setReason("");
      setVersion((v) => v + 1);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
    } finally {
      setBusy(false);
    }
  }

  const close = (
    <button type="button" onClick={() => setForm("none")} className={secondary}>
      Back
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <button type="button" onClick={onBack} className="mb-2 -ml-1 flex items-center gap-1 rounded px-1 text-xs font-semibold text-gray-500 hover:text-orange-700">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          All visits
        </button>
        <div className="flex items-start gap-2">
          <h2 className="mr-auto text-base font-semibold break-words text-gray-900">{visit.customerName ?? "Customer"}</h2>
          <SiteVisitStatusBadge status={visit.status} />
        </div>
        <p className="text-sm text-gray-600">
          {[visit.district, visit.capacityKwp && `${Number(visit.capacityKwp)} kWp`, PURPOSES[visit.purpose].label].filter(Boolean).join(" · ")}
        </p>
        <Link href={`/dashboard/installations/${visit.installationId}`} className="text-xs font-semibold text-orange-700 underline-offset-4 hover:underline">
          View installation
        </Link>
        {visit.note && <p className="mt-2 rounded-md bg-gray-50 px-3 py-2 text-sm break-words text-gray-700">{visit.note}</p>}
      </div>

      {visit.confirmedStartsAt && visit.status !== "cancelled" && (
        <dl className="grid gap-1 text-sm">
          <div>
            <dt className="text-xs text-gray-500">Time</dt>
            <dd className="font-medium text-gray-900">{slotLabel(visit.confirmedStartsAt, visit.confirmedEndsAt!)}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Attending</dt>
            <dd className="font-medium text-gray-900">
              {[visit.technicianId && `${nameOf(visit.technicianId)} (lead)`, ...visit.helperIds.map(nameOf)].filter(Boolean).join(", ")}
            </dd>
          </div>
        </dl>
      )}

      {visit.status === "completed" && (
        <div className="text-sm">
          <p className="font-semibold text-gray-900">{visit.outcome ? OUTCOMES[visit.outcome] : "Completed"}</p>
          <p className="break-words text-gray-600">{visit.completionSummary}</p>
          {visit.outcome && visit.outcome !== "completed" && (
            <button type="button" onClick={onFollowUp} className={`${primary} mt-2`} style={brand}>
              Book follow-up
            </button>
          )}
        </div>
      )}

      {visit.status === "requested" && form === "none" && (
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-xs text-gray-500">Preferred times</legend>
            {preferred.map((slot) => (
              <label key={slot.id} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${slot.id === slotId ? "border-orange-400 bg-orange-50" : "border-gray-200"}`}>
                <input type="radio" name="slot" checked={slot.id === slotId} onChange={() => onSlot(slot.id)} className="accent-orange-500" />
                {slotLabel(slot.startsAt, slot.endsAt)}
              </label>
            ))}
          </fieldset>
          <Picker label="Purpose" heading="Purpose" options={purposeOptions} selected={[purpose]} onChange={([value]) => setPurpose(value as VisitPurpose)} />
          <StepWarning job={job} purpose={purpose} />
          <AttendeeFields companyId={companyId} technicians={technicians} slot={chosen} excludeVisitId={visit.id} lead={lead} helpers={helpers} onLead={setLead} onHelpers={setHelpers} />
          <button
            type="button"
            disabled={busy || !chosen || !lead}
            onClick={() => void run(() => actions.confirm({ slotId, purpose, technicianId: lead, helperIds: helpers.filter((id) => id !== lead) }), "Could not confirm this visit.")}
            className={primary}
            style={brand}
          >
            Confirm visit
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setForm("propose")} className={secondary}>
              Propose other times
            </button>
            <button type="button" onClick={() => setForm("cancel")} className={secondary}>
              Cancel visit
            </button>
          </div>
        </div>
      )}

      {visit.status === "alternatives_offered" && form === "none" && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-gray-500">Proposed times</p>
          {proposed.map((slot) => (
            <p key={slot.id} className="text-sm text-gray-800">
              {slotLabel(slot.startsAt, slot.endsAt)}
            </p>
          ))}
          <button type="button" onClick={() => setForm("cancel")} className={secondary}>
            Cancel visit
          </button>
        </div>
      )}

      {visit.status === "confirmed" && form === "none" && (
        <div className="flex flex-col gap-2">
          {started && (
            <button type="button" onClick={() => setForm("outcome")} className={primary} style={brand}>
              Record outcome
            </button>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm("move")} className={`${secondary} flex-1`}>
              Move visit
            </button>
            <button type="button" onClick={() => setForm("cancel")} className={`${secondary} flex-1`}>
              Cancel visit
            </button>
          </div>
        </div>
      )}

      {form === "propose" && (
        <div className="flex flex-col gap-3">
          {others.map((value, index) => (
            <WhenFields key={index} value={value} onChange={(next) => setOthers(others.map((item, i) => (i === index ? next : item)))} />
          ))}
          {others.length < 3 && (
            <button type="button" onClick={() => setOthers([...others, emptyWhen])} className="self-start text-xs font-semibold text-orange-700 hover:underline">
              Add another time
            </button>
          )}
          <AttendeeFields companyId={companyId} technicians={technicians} slot={offers[0] ?? null} excludeVisitId={visit.id} lead={lead} onLead={setLead} />
          <div className="flex gap-2">
            <button type="button" disabled={busy || !offers.length || !lead} onClick={() => void run(() => actions.propose({ slots: offers, technicianId: lead }), "Could not propose those times.")} className={primary} style={brand}>
              Send proposal
            </button>
            {close}
          </div>
        </div>
      )}

      {form === "move" && (
        <div className="flex flex-col gap-3">
          <WhenFields value={when} onChange={setWhen} />
          <AttendeeFields companyId={companyId} technicians={technicians} slot={moveSlot} excludeVisitId={visit.id} lead={lead} helpers={helpers} onLead={setLead} onHelpers={setHelpers} />
          <label className="text-xs text-gray-500">
            Reason
            <textarea rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={`${field} resize-none`} />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || !moveSlot || !lead || !reason.trim()}
              onClick={() => void run(() => actions.move({ ...moveSlot!, technicianId: lead, helperIds: helpers.filter((id) => id !== lead), reason: reason.trim() }), "Could not move this visit.")}
              className={primary}
              style={brand}
            >
              Save changes
            </button>
            {close}
          </div>
        </div>
      )}

      {form === "cancel" && (
        <div className="flex flex-col gap-3">
          <label className="text-xs text-gray-500">
            Reason for cancellation
            <textarea rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={`${field} resize-none`} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy || !reason.trim()} onClick={() => void run(() => actions.cancel(reason.trim()), "Could not cancel this visit.")} className={primary} style={brand}>
              Cancel visit
            </button>
            {close}
          </div>
        </div>
      )}

      {form === "outcome" && (
        <div className="flex flex-col gap-3">
          <Picker
            label="Outcome"
            heading="Outcome"
            selected={[outcome]}
            onChange={([value]) => setOutcome(value as VisitOutcome)}
            options={(Object.keys(OUTCOMES) as VisitOutcome[]).map((value) => ({ value, label: OUTCOMES[value], Icon: OUTCOME_ICONS[value] }))}
          />
          <label className="text-xs text-gray-500">
            Summary
            <textarea rows={3} maxLength={2000} value={summary} onChange={(e) => setSummary(e.target.value)} className={`${field} resize-none`} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy || !summary.trim()} onClick={() => void run(() => actions.complete({ outcome, summary: summary.trim() }), "Could not record the outcome.")} className={primary} style={brand}>
              Save outcome
            </button>
            {close}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <VisitHistory companyId={companyId} visit={visit} version={version} />
    </div>
  );
}
